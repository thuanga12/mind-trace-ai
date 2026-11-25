"""
Safe migration script to deduplicate consultation conversations by (user_id, professional_id),
link all appointment_ids to the single canonical conversation, and backfill conversation_id on
all consultation_messages.

SAFETY RULES:
- Runs in DRY-RUN mode by default. Pass `--apply` to persist changes.
- Always creates a timestamped JSON backup in `backend/scripts/backups/` before writing.
- Never deletes messages or appointments.
"""

import argparse
import asyncio
import json
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.core.mongodb import MongoDBManager


def _json_default(obj):
    return str(obj)


async def run_migration(apply: bool) -> None:
    await MongoDBManager.connect()
    if not MongoDBManager.is_connected:
        print("ERROR: Cannot connect to MongoDB Atlas.")
        sys.exit(1)

    db = MongoDBManager.get_db()
    ts = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    backup_dir = Path(__file__).resolve().parent / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)

    existing_convs = await db.consultation_conversations.find({}).to_list(length=10000)
    existing_msgs = await db.consultation_messages.find({}).to_list(length=50000)
    existing_apts = await db.appointments.find({}).to_list(length=50000)

    # Step 1: Always backup existing conversations & messages before any modification
    backup_path = backup_dir / f"consultation_chat_backup_{ts}.json"
    backup_payload = {
        "backed_up_at": datetime.utcnow().isoformat(),
        "database": MongoDBManager.db_name,
        "conversations_count": len(existing_convs),
        "messages_count": len(existing_msgs),
        "conversations": existing_convs,
        "messages": existing_msgs,
    }
    backup_path.write_text(json.dumps(backup_payload, default=_json_default, indent=2), encoding="utf-8")
    print(f"[BACKUP] Saved {len(existing_convs)} conversations and {len(existing_msgs)} messages to {backup_path}")

    # Step 2: Group appointments by canonical (user_id, professional_id)
    pairs = {}
    for apt in existing_apts:
        uid = str(apt.get("user_id", ""))
        pid = str(apt.get("professional_id", ""))
        if not uid or not pid:
            continue
        entry = pairs.setdefault(
            (uid, pid),
            {
                "appointment_ids": set(),
                "professional_user_id": None,
                "earliest_created": apt.get("created_at") or datetime.utcnow(),
            },
        )
        entry["appointment_ids"].add(str(apt["_id"]))
        if apt.get("professional_user_id"):
            entry["professional_user_id"] = str(apt["professional_user_id"])
        if apt.get("created_at") and apt["created_at"] < entry["earliest_created"]:
            entry["earliest_created"] = apt["created_at"]

    print(f"[PLAN] Found {len(pairs)} unique (user_id, professional_id) pairs across {len(existing_apts)} appointments.")

    merged_count = 0
    backfilled_msgs = 0

    for (uid, pid), info in pairs.items():
        matching_convs = [
            c for c in existing_convs
            if str(c.get("user_id")) == uid and str(c.get("professional_id")) == pid
        ]
        matching_convs.sort(key=lambda c: c.get("created_at") or datetime.max)

        apt_ids = sorted(info["appointment_ids"])
        if matching_convs:
            canonical = matching_convs[0]
            duplicates = matching_convs[1:]
            for dup in duplicates:
                apt_ids = sorted(set(apt_ids) | {str(x) for x in (dup.get("appointment_ids") or [])})
            if duplicates:
                merged_count += len(duplicates)
                print(f"  - Pair ({uid}, {pid}): merging {len(duplicates)} duplicate conversations into {canonical['_id']}")
        else:
            canonical = None
            duplicates = []

        if not apply:
            continue

        # Upsert canonical conversation
        if canonical is None:
            res = await db.consultation_conversations.insert_one({
                "user_id": uid,
                "professional_id": pid,
                "professional_user_id": info["professional_user_id"],
                "appointment_ids": apt_ids,
                "message_count": 0,
                "last_message_at": info["earliest_created"],
                "created_at": info["earliest_created"],
                "updated_at": datetime.utcnow(),
            })
            canonical_id = str(res.inserted_id)
        else:
            canonical_id = str(canonical["_id"])
            await db.consultation_conversations.update_one(
                {"_id": canonical["_id"]},
                {
                    "$addToSet": {"appointment_ids": {"$each": apt_ids}},
                    "$set": {
                        "professional_user_id": info["professional_user_id"] or canonical.get("professional_user_id"),
                        "updated_at": datetime.utcnow(),
                    },
                },
            )

        # Repoint all messages from duplicate conversations or linked appointments to canonical_id
        dup_ids = [str(d["_id"]) for d in duplicates]
        msg_or = [{"appointment_id": {"$in": apt_ids}}]
        if dup_ids:
            msg_or.append({"conversation_id": {"$in": dup_ids}})

        upd = await db.consultation_messages.update_many(
            {"$or": msg_or},
            {"$set": {"conversation_id": canonical_id}},
        )
        backfilled_msgs += upd.modified_count

        # Recalculate message_count & last_message_at safely
        total_msgs = await db.consultation_messages.count_documents({"conversation_id": canonical_id})
        last_msg = await db.consultation_messages.find_one(
            {"conversation_id": canonical_id},
            sort=[("created_at", -1)],
        )
        await db.consultation_conversations.update_one(
            {"_id": canonical["_id"] if canonical else res.inserted_id},
            {
                "$set": {
                    "message_count": total_msgs,
                    "last_message_at": (last_msg.get("created_at") if last_msg else info["earliest_created"]),
                }
            },
        )

        # Only remove duplicate shells AFTER verifying all messages are moved to canonical_id
        for dup in duplicates:
            remaining = await db.consultation_messages.count_documents({"conversation_id": str(dup["_id"])})
            if remaining == 0:
                await db.consultation_conversations.delete_one({"_id": dup["_id"]})

    mode = "APPLIED" if apply else "DRY-RUN (pass --apply to execute)"
    print(f"[DONE - {mode}] Duplicate conversations merged: {merged_count}, Messages linked: {backfilled_msgs}")
    await MongoDBManager.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Safely deduplicate consultation conversations.")
    parser.add_argument("--apply", action="store_true", help="Apply migration changes after backup.")
    args = parser.parse_args()
    asyncio.run(run_migration(apply=args.apply))
