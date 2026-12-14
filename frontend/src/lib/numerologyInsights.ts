/**
 * Pythagorean Numerology Engine & Structured Vietnamese Insights
 * Computes Destiny (Expression), Soul Urge, Personality, Personal Year,
 * 3x3 Birth Chart (1-9), Pinnacles, and 5 thematic reflection areas.
 */

const PYTHAGOREAN_MAP: Record<string, number> = {
  A: 1, J: 1, S: 1,
  B: 2, K: 2, T: 2,
  C: 3, L: 3, U: 3,
  D: 4, M: 4, V: 4,
  E: 5, N: 5, W: 5,
  F: 6, O: 6, X: 6,
  G: 7, P: 7, Y: 7,
  H: 8, Q: 8, Z: 8,
  I: 9, R: 9,
};

const VOWELS = new Set(["A", "E", "I", "O", "U", "Y"]);

export function stripVietnamese(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

export function reduceNumber(n: number, keepMaster = true): number {
  let cur = Math.abs(Math.floor(n));
  while (cur > 9) {
    if (keepMaster && (cur === 11 || cur === 22 || cur === 33)) {
      return cur;
    }
    cur = String(cur)
      .split("")
      .reduce((acc, ch) => acc + Number(ch), 0);
  }
  return cur;
}

export interface BirthChartData {
  counts: Record<number, number>;
  present: number[];
  missing: number[];
  arrows: string[];
}

export interface PinnacleStage {
  stage: number;
  ageRange: string;
  number: number;
  theme: string;
}

export interface ExtendedNumerologyProfile {
  lifePath: number;
  destiny: number | null;
  soulUrge: number | null;
  personality: number | null;
  personalYear: number;
  birthChart: BirthChartData;
  pinnacles: PinnacleStage[];
  themes: {
    personalityInner: {
      summary: string;
      actionStyle: string;
      innerDesire: string;
      outerImpression: string;
    };
    careerFinance: {
      industries: string[];
      workEnvironment: string;
      financeStyle: string;
      vipStrategy: string;
    };
    relationships: {
      loveStyle: string;
      compatibleNumbers: number[];
      communicationTip: string;
      vipPartnerInsight: string;
    };
    lifeCycles: {
      personalYearMeaning: string;
      cycleAdvice: string;
    };
    nameAndNumbers: {
      nameEnergy: string;
      harmoniousNumbers: number[];
      vipNamingTip: string;
    };
  };
}

const CORE_TRAITS: Record<
  number,
  {
    short: string;
    actionStyle: string;
    innerDesire: string;
    outerImpression: string;
    industries: string[];
    workEnv: string;
    finance: string;
    vipCareer: string;
    love: string;
    compat: number[];
    commTip: string;
    vipLove: string;
    harmonious: number[];
  }
> = {
  1: {
    short: "Tiên phong, độc lập và giàu ý chí tự chủ",
    actionStyle: "Chủ động khởi xướng, thích tự quyết định và đi đầu trong hướng đi mới.",
    innerDesire: "Khát khao được tự do thể hiện bản sắc cá nhân và tạo dấu ấn riêng.",
    outerImpression: "Tự tin, quyết đoán, có khí chất người dẫn dắt.",
    industries: ["Khởi nghiệp & Quản trị", "Thiết kế sản phẩm", "Công nghệ & Đổi mới", "Tư vấn chiến lược"],
    workEnv: "Môi trường trao quyền tự chủ cao, ít gò bó vi mô và khuyến khích sáng kiến.",
    finance: "Có khả năng tạo thu nhập chủ động tốt; cần đặt kế hoạch dự phòng để tránh chi theo hứng khởi.",
    vipCareer: "Tập trung xây dựng một lĩnh vực chuyên môn mũi nhọn và rèn kỹ năng lắng nghe đồng đội để nhân rộng sức ảnh hưởng.",
    love: "Chân thành, bảo vệ người thương nhưng cần giữ không gian riêng và tránh áp đặt nhịp độ.",
    compat: [3, 5, 9],
    commTip: "Lắng nghe trọn vẹn trước khi đưa ra giải pháp nhanh cho đối phương.",
    vipLove: "Mối quan hệ bền vững nhất khi cả hai cùng tôn trọng sự độc lập và có mục tiêu phát triển song hành.",
    harmonious: [1, 3, 5, 9],
  },
  2: {
    short: "Tinh tế, đồng cảm và giỏi kết nối hài hòa",
    actionStyle: "Cẩn trọng, hợp tác, ưu tiên sự êm ấm và hiểu sâu cảm xúc của mọi người.",
    innerDesire: "Mong muốn được thấu hiểu chân thành, bình yên và đồng hành trong sự tin cậy.",
    outerImpression: "Dịu dàng, lịch thiệp, dễ tạo cảm giác an toàn ngay từ lần đầu gặp.",
    industries: ["Tâm lý & Tham vấn", "Nhân sự & Đào tạo", "Chăm sóc khách hàng", "Nghệ thuật & Ngoại giao"],
    workEnv: "Đội nhóm thân thiện, tôn trọng lẫn nhau, nhịp độ ổn định và có ý nghĩa nhân văn.",
    finance: "Quản lý chi tiêu chừng mực, thích sự an toàn; nên học thêm kỹ năng thương lượng giá trị bản thân.",
    vipCareer: "Phát huy lợi thế kết nối & điều phối — bạn rất phù hợp vai trò cầu nối giữa con người và chiến lược.",
    love: "Tận tâm, chu đáo; cần chú ý đặt ranh giới lành mạnh để không tự làm mình kiệt sức vì chiều lòng người khác.",
    compat: [4, 6, 8],
    commTip: "Nói rõ nhu cầu thật của bản thân thay vì mong người khác tự đoán.",
    vipLove: "Khi bạn chọn người biết trân trọng sự tử tế của mình, tình cảm sẽ trở thành bến đỗ cực kỳ vững chắc.",
    harmonious: [2, 4, 6, 8],
  },
  3: {
    short: "Sáng tạo, truyền cảm hứng và giàu biểu đạt",
    actionStyle: "Linh hoạt, giàu năng lượng ngôn từ, dễ lan tỏa sự lạc quan tới xung quanh.",
    innerDesire: "Mong muốn được sáng tạo tự do, chia sẻ câu chuyện và mang lại niềm vui.",
    outerImpression: "Cởi mở, duyên dáng, giàu sức sống và có gu thẩm mỹ riêng.",
    industries: ["Truyền thông & Nội dung", "Thiết kế & Nghệ thuật", "Giáo dục & Diễn thuyết", "Marketing sáng tạo"],
    workEnv: "Không gian năng động, nhiều ý tưởng mới, có cơ hội giao tiếp và thể hiện cá tính.",
    finance: "Dễ tạo thu nhập từ tài năng sáng tạo; nên thiết lập quỹ tiết kiệm tự động để cân bằng chi tiêu cảm hứng.",
    vipCareer: "Chọn 1–2 dự án trọng tâm mỗi quý và hoàn thành trọn vẹn thay vì dàn trải quá nhiều ý tưởng cùng lúc.",
    love: "Ấm áp, hài hước, thích những trải nghiệm mới mẻ cùng nhau; cần học cách trò chuyện sâu khi có bất đồng.",
    compat: [1, 5, 6, 9],
    commTip: "Dành thời gian lắng nghe cảm xúc sâu lắng của bản thân thay vì chỉ giữ vẻ vui vẻ bên ngoài.",
    vipLove: "Sự chân thành trong cả những lúc yếu lòng sẽ giúp mối quan hệ của bạn sâu sắc và bền chặt hơn nhiều.",
    harmonious: [1, 3, 5, 6],
  },
  4: {
    short: "Vững chãi, thực tế và đáng tin cậy",
    actionStyle: "Có kế hoạch rõ ràng, kiên trì làm từng bước chắc chắn và đề cao chữ tín.",
    innerDesire: "Mong muốn xây dựng nền tảng an toàn, ổn định và giá trị bền lâu.",
    outerImpression: "Điềm đạm, chỉn chu, trách nhiệm và tạo cảm giác vững tâm.",
    industries: ["Kỹ thuật & Công nghệ", "Tài chính & Kế toán", "Quản lý vận hành", "Kiến trúc & Xây dựng"],
    workEnv: "Quy trình minh bạch, mục tiêu rõ ràng, ghi nhận nỗ lực thực chất.",
    finance: "Khả năng tích lũy và lập ngân sách rất tốt; nên dành thêm khoản nhỏ cho nghỉ ngơi tái tạo năng lượng.",
    vipCareer: "Kết hợp thế mạnh hệ thống với sự linh hoạt thích nghi công nghệ mới sẽ giúp bạn bứt phá bền vững.",
    love: "Chung thủy, thể hiện yêu thương qua hành động thiết thực; đôi khi cần mềm mại hơn trong lời nói.",
    compat: [2, 6, 8],
    commTip: "Cho phép bản thân và người thương có khoảng linh hoạt thay vì giữ mọi thứ quá khuôn mẫu.",
    vipLove: "Khi bạn cởi mở chia sẻ cảm xúc bên trong, đối phương sẽ càng trân trọng sự vững chãi của bạn.",
    harmonious: [2, 4, 6, 8],
  },
  5: {
    short: "Linh hoạt, yêu tự do và thích khám phá",
    actionStyle: "Nhanh nhạy với thay đổi, học hỏi đa dạng và thích trải nghiệm thực tế.",
    innerDesire: "Khát khao sự tự do, mở rộng chân trời và không bị bó hẹp trong lối mòn.",
    outerImpression: "Trẻ trung, thú vị, dễ bắt chuyện và giàu năng lượng khám phá.",
    industries: ["Du lịch & Trải nghiệm", "Kinh doanh & Đối ngoại", "Truyền thông số", "Công nghệ linh hoạt"],
    workEnv: "Linh hoạt địa điểm/thời gian, công việc đa dạng và có không gian thử nghiệm.",
    finance: "Nhiều nguồn cơ hội linh hoạt; nên thiết lập nguyên tắc kỷ luật tài chính để giữ đà tăng trưởng.",
    vipCareer: "Biến khả năng thích nghi nhanh thành lợi thế tư vấn/kết nối đa lĩnh vực, kết hợp thói quen hoàn tất mục tiêu ngắn hạn.",
    love: "Thú vị, chân thành, cần sự tin tưởng và không gian phát triển riêng trong mối quan hệ.",
    compat: [1, 3, 7, 9],
    commTip: "Cam kết rõ ràng ở những điều cốt lõi để người bên cạnh luôn cảm thấy an tâm.",
    vipLove: "Một người bạn đồng hành cởi mở và tôn trọng sự tự do lành mạnh sẽ giúp bạn gắn bó lâu dài.",
    harmonious: [1, 3, 5, 7],
  },
  6: {
    short: "Ấm áp, trách nhiệm và giàu lòng chăm sóc",
    actionStyle: "Quan tâm chu đáo đến gia đình, cộng đồng và luôn hướng tới sự hài hòa.",
    innerDesire: "Mong muốn được yêu thương, chăm sóc và tạo dựng tổ ấm an lành.",
    outerImpression: "Gần gũi, đáng tin, tinh tế và giàu năng lượng chữa lành.",
    industries: ["Giáo dục & Chăm sóc sức khỏe", "Tâm lý & Cộng đồng", "Thiết kế nội thất/Thẩm mỹ", "Quản lý dịch vụ"],
    workEnv: "Môi trường ấm áp, coi trọng con người và tạo giá trị thiết thực cho cộng đồng.",
    finance: "Chi tiêu hướng về gia đình và chất lượng sống; cần cân bằng giữa cho đi và tích lũy cho bản thân.",
    vipCareer: "Xây dựng ranh giới công việc rõ ràng để lòng tận tâm của bạn trở thành sức mạnh bền bỉ chứ không gây kiệt sức.",
    love: "Sâu sắc, thủy chung, chăm sóc hết lòng; hãy nhớ cho phép người khác cũng được chăm sóc lại bạn.",
    compat: [2, 3, 4, 9],
    commTip: "Phân biệt giữa quan tâm chân thành và lo lắng thay cho quyết định của người khác.",
    vipLove: "Sự cân bằng giữa yêu thương bản thân và yêu thương người thân chính là chìa khóa hạnh phúc của bạn.",
    harmonious: [2, 3, 6, 9],
  },
  7: {
    short: "Sâu sắc, ham học hỏi và giàu trực giác",
    actionStyle: "Quan sát kỹ lưỡng, phân tích thấu đáo và cần khoảng lặng để nạp lại năng lượng.",
    innerDesire: "Khát khao hiểu rõ bản chất vấn đề, tìm kiếm sự thật và chiều sâu nội tâm.",
    outerImpression: "Điềm tĩnh, trí tuệ, có chiều sâu và đôi chút bí ẩn.",
    industries: ["Nghiên cứu & Dữ liệu", "Công nghệ & Phân tích", "Giảng dạy chuyên sâu", "Tâm lý & Triết học"],
    workEnv: "Yên tĩnh, đề cao chất lượng chuyên môn, cho phép làm việc sâu (deep work).",
    finance: "Chi tiêu chọn lọc, ưu tiên tri thức và chất lượng; phù hợp kế hoạch đầu tư dài hạn có nghiên cứu kỹ.",
    vipCareer: "Chia sẻ tri thức bạn tích lũy được thông qua viết lách, giảng dạy hoặc tư vấn chuyên sâu sẽ mở ra nhiều cơ hội lớn.",
    love: "Cần sự kết nối trí tuệ và tôn trọng khoảng không gian riêng tư của nhau.",
    compat: [5, 7, 9, 11],
    commTip: "Mở lòng chia sẻ suy nghĩ của mình thành lời thay vì giữ hết trong nội tâm.",
    vipLove: "Khi bạn chọn tin tưởng và chia sẻ từng bước nhỏ, mối quan hệ sẽ có chiều sâu hiếm có.",
    harmonious: [5, 7, 9, 11],
  },
  8: {
    short: "Bản lĩnh, có tầm nhìn và năng lực tổ chức",
    actionStyle: "Tập trung vào kết quả thực tế, kiên cường trước áp lực và giỏi quản trị nguồn lực.",
    innerDesire: "Mong muốn đạt được sự tự chủ vững chắc và tạo tác động rõ rệt trong cuộc sống.",
    outerImpression: "Chững chạc, mạnh mẽ, chuyên nghiệp và có sức thuyết phục.",
    industries: ["Quản trị kinh doanh", "Tài chính & Đầu tư", "Pháp lý & Điều hành", "Bất động sản & Thương mại"],
    workEnv: "Môi trường chuyên nghiệp, có lộ trình thăng tiến rõ và ghi nhận hiệu quả.",
    finance: "Nhạy bén với giá trị và quản trị dòng tiền; cần cân bằng giữa mục tiêu vật chất và sức khỏe tinh thần.",
    vipCareer: "Kết hợp năng lực điều hành với sự đồng cảm sẽ giúp bạn trở thành người lãnh đạo vừa vững vừa được tin yêu.",
    love: "Mạnh mẽ, muốn che chở và xây dựng tương lai vững vàng cho người thương; hãy dành thêm thời gian lắng nghe cảm xúc.",
    compat: [2, 4, 6, 22],
    commTip: "Cho phép mình thả lỏng khi về nhà, không cần gồng mình giải quyết mọi việc một mình.",
    vipLove: "Mối quan hệ viên mãn nhất khi cả hai là bạn đồng hành bình đẳng, cùng chia sẻ cả thành công lẫn mệt mỏi.",
    harmonious: [2, 4, 8, 22],
  },
  9: {
    short: "Nhân ái, bao dung và giàu lý tưởng sống",
    actionStyle: "Nhìn rộng, sẵn sàng sẻ chia và luôn mong đóng góp điều tốt đẹp cho tập thể.",
    innerDesire: "Mong muốn sống một cuộc đời có ý nghĩa, lan tỏa sự tử tế và chữa lành.",
    outerImpression: "Ấm áp, từng trải, giàu lòng trắc ẩn và truyền cảm hứng nhân văn.",
    industries: ["Giáo dục & Phi lợi nhuận", "Nghệ thuật & Văn hóa", "Y tế & Sức khỏe tinh thần", "Tư vấn & Phát triển cộng đồng"],
    workEnv: "Có sứ mệnh tích cực, đề cao giá trị nhân văn và sự tử tế.",
    finance: "Rộng rãi, sẵn sàng giúp đỡ; cần đặt ranh giới tài chính rõ ràng để chăm lo tốt cho chính mình trước.",
    vipCareer: "Gắn chuyên môn thực tế với giá trị phụng sự cộng đồng sẽ mang lại cho bạn cả sự trọn vẹn lẫn thu nhập bền vững.",
    love: "Bao dung, sâu sắc; cần học cách buông bỏ những tổn thương cũ nhẹ nhàng để đón nhận tình yêu mới trọn vẹn.",
    compat: [1, 3, 6, 7],
    commTip: "Chăm sóc cảm xúc của chính mình cũng quan trọng không kém việc giúp đỡ người khác.",
    vipLove: "Sự chân thành và cùng chung lý tưởng sống sẽ tạo nên mối liên kết cực kỳ bền bỉ cho bạn.",
    harmonious: [1, 3, 6, 9],
  },
  11: {
    short: "Trực giác nhạy bén, tinh tế và truyền cảm hứng",
    actionStyle: "Cảm nhận sâu sắc dòng chảy cảm xúc, giàu sáng tạo và tầm nhìn nhân văn.",
    innerDesire: "Mong muốn đánh thức sự thấu hiểu, kết nối tinh thần và lan tỏa ánh sáng dịu nhẹ.",
    outerImpression: "Tinh tế, cuốn hút tự nhiên và có sức lắng nghe sâu sắc.",
    industries: ["Tâm lý & Coaching", "Nghệ thuật & Sáng tạo", "Giáo dục & Truyền cảm hứng", "Nghiên cứu con người"],
    workEnv: "Nhân văn, ít xung đột tiêu cực, tôn trọng trực giác và chiều sâu sáng tạo.",
    finance: "Phát triển tốt khi làm công việc đúng giá trị; cần giữ thói quen nghỉ ngơi đều để tránh quá tải cảm xúc.",
    vipCareer: "Giữ nền tảng sinh hoạt thực tế vững vàng (giấc ngủ, lịch trình) sẽ giúp trực giác của bạn tỏa sáng ổn định nhất.",
    love: "Sâu sắc, nhạy cảm; cần người bạn đời biết lắng nghe và trân trọng thế giới nội tâm phong phú của bạn.",
    compat: [2, 6, 7, 9],
    commTip: "Bảo vệ năng lượng cá nhân bằng những khoảng lặng mỗi ngày.",
    vipLove: "Khi bạn cảm thấy an toàn về mặt cảm xúc, tình yêu của bạn sẽ trở nên cực kỳ dịu dàng và truyền cảm hứng.",
    harmonious: [2, 7, 9, 11],
  },
  22: {
    short: "Kiến tạo lớn, thực tế và giàu tầm nhìn",
    actionStyle: "Biết biến ý tưởng lớn thành kế hoạch cụ thể từng bước vững chắc.",
    innerDesire: "Mong muốn xây dựng những giá trị bền vững mang lại lợi ích cho nhiều người.",
    outerImpression: "Vững vàng, đáng tin cậy và có năng lực tổ chức nổi bật.",
    industries: ["Kiến trúc & Quy hoạch", "Điều hành dự án lớn", "Công nghệ & Hệ thống", "Giáo dục & Tổ chức xã hội"],
    workEnv: "Có tầm nhìn dài hạn, quy mô rõ ràng và đề cao giá trị thực chất.",
    finance: "Tiềm năng xây dựng tài sản bền vững; cần chia nhỏ mục tiêu để không tự tạo áp lực quá lớn.",
    vipCareer: "Tập trung vào từng cột mốc thực tế theo từng quý sẽ giúp bạn biến tầm nhìn dài hạn thành kết quả rõ rệt.",
    love: "Chân thành, có trách nhiệm dài lâu; hãy dành thời gian tận hưởng những niềm vui giản dị bên người thương.",
    compat: [4, 6, 8, 11],
    commTip: "Đừng ôm hết trách nhiệm lớn một mình — hãy chia sẻ gánh nặng cùng người bạn tin cậy.",
    vipLove: "Một mối quan hệ dựa trên sự tôn trọng và đồng hành thực tế sẽ tiếp thêm sức mạnh rất lớn cho bạn.",
    harmonious: [4, 6, 8, 22],
  },
  33: {
    short: "Chữa lành, bao dung và lan tỏa tình thương",
    actionStyle: "Nuôi dưỡng, hướng dẫn và nâng đỡ người khác bằng sự dịu dàng chân thành.",
    innerDesire: "Mong muốn mang lại sự an lành, chữa lành và kết nối yêu thương.",
    outerImpression: "Ấm áp, nhân hậu và mang lại cảm giác được chở che.",
    industries: ["Chăm sóc sức khỏe tinh thần", "Giáo dục & Cố vấn", "Nghệ thuật chữa lành", "Hoạt động cộng đồng"],
    workEnv: "Môi trường tử tế, đề cao giá trị chăm sóc con người.",
    finance: "Cân bằng giữa sự hào phóng và chăm lo nền tảng an toàn cho bản thân.",
    vipCareer: "Hãy chăm sóc năng lượng của chính mình trước tiên để sự nâng đỡ bạn dành cho người khác luôn bền bỉ.",
    love: "Sâu lắng, vị tha và chân thành; xứng đáng nhận lại sự trân trọng tương xứng.",
    compat: [2, 6, 9, 11],
    commTip: "Học cách nói 'mình cần nghỉ ngơi' một cách nhẹ nhàng mà không thấy áy náy.",
    vipLove: "Hạnh phúc đến từ sự sẻ chia hai chiều, nơi cả hai cùng nâng đỡ và lớn lên.",
    harmonious: [3, 6, 9, 33],
  },
};

const PERSONAL_YEAR_NOTES: Record<number, string> = {
  1: "Năm của khởi đầu mới, gieo hạt giống thói quen và mạnh dạn thử hướng đi mới.",
  2: "Năm của sự lắng nghe, hợp tác, chữa lành nhẹ nhàng và nuôi dưỡng các mối quan hệ.",
  3: "Năm của sáng tạo, giao tiếp cởi mở, học hỏi và tìm lại niềm vui giản dị.",
  4: "Năm của củng cố nền tảng, sắp xếp nhịp sống ổn định và chăm sóc sức khỏe thể chất.",
  5: "Năm của sự linh hoạt, mở rộng trải nghiệm và thích nghi với những thay đổi tích cực.",
  6: "Năm của gia đình, tình cảm, sự chăm sóc bản thân và cân bằng trách nhiệm.",
  7: "Năm của chiêm nghiệm nội tâm, học sâu, nghỉ ngơi và thấu hiểu chính mình hơn.",
  8: "Năm của gặt hái nỗ lực, củng cố năng lực cá nhân và quản lý nguồn lực hiệu quả.",
  9: "Năm của khép lại êm đẹp những điều đã cũ, buông bỏ nhẹ nhàng để đón chu kỳ mới.",
};

export function computeExtendedNumerology(
  birthDate: string,
  fullName: string,
  lifePathNumber: number,
  analysisYear = new Date().getFullYear()
): ExtendedNumerologyProfile {
  const cleanName = stripVietnamese(fullName || "");

  let destiny: number | null = null;
  let soulUrge: number | null = null;
  let personality: number | null = null;

  if (cleanName.length >= 2) {
    let totalAll = 0;
    let totalVowels = 0;
    let totalConsonants = 0;
    for (const ch of cleanName) {
      const val = PYTHAGOREAN_MAP[ch] || 0;
      totalAll += val;
      if (VOWELS.has(ch)) {
        totalVowels += val;
      } else {
        totalConsonants += val;
      }
    }
    destiny = reduceNumber(totalAll, true);
    soulUrge = totalVowels > 0 ? reduceNumber(totalVowels, true) : null;
    personality = totalConsonants > 0 ? reduceNumber(totalConsonants, true) : null;
  }

  // Birth Chart 1..9 from YYYY-MM-DD digits
  const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 };
  const digits = (birthDate || "").replace(/\D/g, "");
  for (const ch of digits) {
    const num = Number(ch);
    if (num >= 1 && num <= 9) {
      counts[num] += 1;
    }
  }
  const present = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => counts[n] > 0);
  const missing = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((n) => counts[n] === 0);

  const arrows: string[] = [];
  if (counts[1] && counts[5] && counts[9]) arrows.push("Mũi tên Quyết tâm (1-5-9): Kiên trì theo đuổi mục tiêu đến cùng.");
  if (counts[3] && counts[6] && counts[9]) arrows.push("Mũi tên Trí tuệ (3-6-9): Tư duy phân tích và trí nhớ sắc bén.");
  if (counts[2] && counts[5] && counts[8]) arrows.push("Mũi tên Cân bằng cảm xúc (2-5-8): Trực giác và khả năng điều hòa nội tâm tốt.");
  if (counts[1] && counts[4] && counts[7]) arrows.push("Mũi tên Thực tế (1-4-7): Giỏi hành động cụ thể và tổ chức công việc.");
  if (counts[1] && counts[2] && counts[3]) arrows.push("Mũi tên Kế hoạch (1-2-3): Thích sắp xếp mọi thứ rõ ràng, mạch lạc.");
  if (counts[4] && counts[5] && counts[6]) arrows.push("Mũi tên Ý chí (4-5-6): Nội lực vững vàng và tinh thần trách nhiệm cao.");
  if (counts[7] && counts[8] && counts[9]) arrows.push("Mũi tên Hành động (7-8-9): Chủ động trải nghiệm và biến suy nghĩ thành việc làm.");

  // Personal Year & 4 Pinnacles
  const parts = (birthDate || "1996-08-15").split("-").map(Number);
  const y = parts[0] || 1996;
  const m = parts[1] || 8;
  const d = parts[2] || 15;

  const personalYear = reduceNumber(reduceNumber(d, false) + reduceNumber(m, false) + reduceNumber(analysisYear, false), false);

  const reducedLife = reduceNumber(lifePathNumber, false);
  const firstEnd = 36 - reducedLife;
  const p1 = reduceNumber(reduceNumber(m, false) + reduceNumber(d, false), true);
  const p2 = reduceNumber(reduceNumber(d, false) + reduceNumber(y, false), true);
  const p3 = reduceNumber(p1 + p2, true);
  const p4 = reduceNumber(reduceNumber(m, false) + reduceNumber(y, false), true);

  const pinnacles: PinnacleStage[] = [
    { stage: 1, ageRange: `0 – ${firstEnd} tuổi`, number: p1, theme: (CORE_TRAITS[p1] || CORE_TRAITS[reduceNumber(p1, false)]).short },
    { stage: 2, ageRange: `${firstEnd + 1} – ${firstEnd + 9} tuổi`, number: p2, theme: (CORE_TRAITS[p2] || CORE_TRAITS[reduceNumber(p2, false)]).short },
    { stage: 3, ageRange: `${firstEnd + 10} – ${firstEnd + 18} tuổi`, number: p3, theme: (CORE_TRAITS[p3] || CORE_TRAITS[reduceNumber(p3, false)]).short },
    { stage: 4, ageRange: `Từ ${firstEnd + 19} tuổi trở đi`, number: p4, theme: (CORE_TRAITS[p4] || CORE_TRAITS[reduceNumber(p4, false)]).short },
  ];

  const baseTrait = CORE_TRAITS[lifePathNumber] || CORE_TRAITS[reduceNumber(lifePathNumber, false)] || CORE_TRAITS[1];
  const soulTrait = soulUrge ? CORE_TRAITS[soulUrge] || CORE_TRAITS[reduceNumber(soulUrge, false)] : baseTrait;
  const persTrait = personality ? CORE_TRAITS[personality] || CORE_TRAITS[reduceNumber(personality, false)] : baseTrait;

  return {
    lifePath: lifePathNumber,
    destiny,
    soulUrge,
    personality,
    personalYear,
    birthChart: { counts, present, missing, arrows },
    pinnacles,
    themes: {
      personalityInner: {
        summary: baseTrait.short,
        actionStyle: baseTrait.actionStyle,
        innerDesire: soulTrait.innerDesire,
        outerImpression: persTrait.outerImpression,
      },
      careerFinance: {
        industries: baseTrait.industries,
        workEnvironment: baseTrait.workEnv,
        financeStyle: baseTrait.finance,
        vipStrategy: baseTrait.vipCareer,
      },
      relationships: {
        loveStyle: baseTrait.love,
        compatibleNumbers: baseTrait.compat,
        communicationTip: baseTrait.commTip,
        vipPartnerInsight: baseTrait.vipLove,
      },
      lifeCycles: {
        personalYearMeaning: PERSONAL_YEAR_NOTES[personalYear] || PERSONAL_YEAR_NOTES[1],
        cycleAdvice: `Năm cá nhân ${personalYear} (${analysisYear}) là lời gợi mở nhịp độ ưu tiên — bạn luôn có toàn quyền chủ động điều chỉnh theo sức khỏe và hoàn cảnh thực tế.`,
      },
      nameAndNumbers: {
        nameEnergy:
          destiny !== null
            ? `Họ tên "${fullName.trim()}" mang rung động Số Vận Mệnh ${destiny}${soulUrge ? `, Số Linh Hồn ${soulUrge}` : ""}${personality ? ` và Số Nhân Cách ${personality}` : ""} — gợi mở cách bạn thể hiện năng lực và kết nối với thế giới.`
            : "Hãy nhập đầy đủ họ và tên có dấu hoặc không dấu ở ô phía trên để hệ thống tính thêm Số Vận Mệnh, Số Linh Hồn và Số Nhân Cách.",
        harmoniousNumbers: baseTrait.harmonious,
        vipNamingTip: `Các con số hài hòa với năng lượng chủ đạo ${lifePathNumber} là nhóm số ${baseTrait.harmonious.join(", ")} — thường được dùng làm gợi ý tham khảo nhẹ nhàng khi chọn tên dự án, thương hiệu hoặc con số yêu thích.`,
      },
    },
  };
}
