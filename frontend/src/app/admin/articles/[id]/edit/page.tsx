"use client";

import React from "react";
import { useParams } from "next/navigation";
import { ArticleEditorForm } from "@/components/admin/ArticleEditorForm";

export default function AdminEditArticlePage() {
  const params = useParams<{ id: string }>();
  return <ArticleEditorForm articleId={params?.id} />;
}
