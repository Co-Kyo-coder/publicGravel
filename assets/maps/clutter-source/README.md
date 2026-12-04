# 杂物源图
内置imagegen生成，3列2行透明图集，顺序paper/rag/splinters/glass/oil/damp。提示要求：冷灰监狱风格，低饱和、可读24px轮廓、独立物件、无地板背景；污渍平面。生成图仍含柔边光晕，prepare_clutter_sources.py以alpha>=240保留主体，再由构建工具最近邻缩小和原生修边。
