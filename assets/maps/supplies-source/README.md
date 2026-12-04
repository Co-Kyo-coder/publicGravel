# 场景补给源图
内置imagegen生成透明4列3行图集，按行顺序：rust/water/mold/soot，bread/apple/bucket/sack，fence/fence-vertical/debris/rope。提示要求冷灰低饱和监狱风格、24px可读块状像素、独立物件、硬边透明、污渍平面、木栅栏可拼接。prepare_supplies_sources.py拆分并二值alpha，栅栏沿连接轴去除空白。大小污渍均从大源图直接最近邻采样；最终原生修边、低对比色彩收敛见pixel_edges.py。
