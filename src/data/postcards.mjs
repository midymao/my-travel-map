export const postcards = [
  ["vienna", "维也纳", "VIENNA", "红瓦屋顶与圆顶", "Vienna.png"], ["vientiane", "万象", "VIENTIANE", "石拱门与层叠屋檐", "万象凯旋门地图风光 પોસ્ટ卡.png"], ["istanbul", "伊斯坦布尔", "ISTANBUL", "圆顶尖塔与旗帜", "伊斯坦布尔清真寺与博斯普鲁斯地图海报.png"],
  ["florence", "佛罗伦萨", "FLORENCE", "河畔红顶与钟楼", "佛罗伦萨天际线与地形图韵律.png"], ["saint-petersburg", "圣彼得堡", "ST. PETERSBURG", "长窗宫墙与广场", "冬宫映照圣彼得堡地图.png"], ["listvyanka", "利斯特维扬卡", "LISTVYANKA", "栈桥与湖岸白屋", "利斯特维扬卡湖畔地图海报.png"],
  ["siem-reap", "暹粒", "SIEM REAP", "层叠石塔与草坪", "吴哥窟：暹粒地图之旅.png"], ["canberra", "堪培拉", "CANBERRA", "秋树湖畔与长椅", "坎培拉湖畔与电讯塔地图景观.png"], ["great-ocean-road", "大洋路", "GREAT OCEAN ROAD", "浪间石柱与断崖", "墨尔本大洋路十二门徒岩地图海报.png"],
  ["auckland", "奥克兰", "AUCKLAND", "帆桅与港湾高塔", "奥克兰港湾与天际线地图海报.png"], ["baghdad", "巴格达", "BAGHDAD", "广场上交叉的双剑", "巴格达胜利之手地图海报.png"], ["budapest", "布达佩斯", "BUDAPEST", "河畔尖塔与红顶", "布达佩斯：多瑙河畔地图风光.png"],
  ["tehran", "德黑兰", "TEHRAN", "白色拱塔与广场", "德黑兰自由塔地图旅行海报.png"], ["sydney", "悉尼", "SYDNEY", "港湾白帆与高楼", "悉尼天际线与港湾地图 至尚_人人碰.png"], ["brunei", "文莱", "BRUNEI", "椰影环绕碧池", "文莱海滨度假胜景地图海报.png"],
  ["fiji", "斐济", "FIJI", "浅海小舟与岛影", "斐济群岛海岸地图之旅.png"], ["johor-bahru", "新山", "JOHOR BAHRU", "红墙庙宇与石像", "柔佛古庙地图风情.png"], ["vatican", "梵蒂冈", "VATICAN CITY", "石柱雕像与山墙", "梵蒂冈圣彼得大殿地图叠影.png"],
  ["whitehaven", "白天堂海滩", "WHITEHAVEN BEACH", "白沙浅滩与碧海", "白天堂海滩地图风光海报.png"], ["rome", "罗马", "ROME", "古柱残墙与绿树", "罗马古迹与地图叠影.png"], ["moscow", "莫斯科", "MOSCOW", "彩色穹顶与尖塔", "莫斯科圣瓦西里大教堂地图明信片.png"],
  ["salzburg", "萨尔茨堡", "SALZBURG", "河上长桥与山堡", "萨尔茨堡爱心桥与城堡全景.png"], ["sarajevo", "萨拉热窝", "SARAJEVO", "石拱桥与河岸楼房", "萨拉热窝桥畔地图风光.png"], ["sihanoukville", "西哈努克市", "SIHANOUKVILLE", "心形木架与沙滩", "西哈努克海岸心形地图之旅.png"],
  ["belgrade", "贝尔格莱德", "BELGRADE", "草坪旗阵与白楼", "贝尔格莱德城市地图与政府大厦.png"], ["phnom-penh", "金边", "PHNOM PENH", "金色屋脊与尖塔", "金色皇宫映照金边地图.png"],
].map(([id, title, destination, scene, original]) => ({
  id, title, destination, scene,
  originalImage: `/images/postcards/${encodeURIComponent(original)}`,
  fullImage: `/images/postcard-display/${id}.webp`,
  image: `/images/postcards/${id}.webp`,
}));
