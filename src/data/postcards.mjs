export const postcards = [
  ["vienna", "维也纳", "VIENNA", "红瓦屋顶与圆顶"], ["vientiane", "万象", "VIENTIANE", "石拱门与层叠屋檐"], ["istanbul", "伊斯坦布尔", "ISTANBUL", "圆顶尖塔与旗帜"],
  ["florence", "佛罗伦萨", "FLORENCE", "河畔红顶与钟楼"], ["saint-petersburg", "圣彼得堡", "ST. PETERSBURG", "长窗宫墙与广场"], ["listvyanka", "利斯特维扬卡", "LISTVYANKA", "栈桥与湖岸白屋"],
  ["siem-reap", "暹粒", "SIEM REAP", "层叠石塔与草坪"], ["canberra", "堪培拉", "CANBERRA", "秋树湖畔与长椅"], ["great-ocean-road", "大洋路", "GREAT OCEAN ROAD", "浪间石柱与断崖"],
  ["auckland", "奥克兰", "AUCKLAND", "帆桅与港湾高塔"], ["baghdad", "巴格达", "BAGHDAD", "广场上交叉的双剑"], ["budapest", "布达佩斯", "BUDAPEST", "河畔尖塔与红顶"],
  ["tehran", "德黑兰", "TEHRAN", "白色拱塔与广场"], ["sydney", "悉尼", "SYDNEY", "港湾白帆与高楼"], ["brunei", "文莱", "BRUNEI", "椰影环绕碧池"],
  ["fiji", "斐济", "FIJI", "浅海小舟与岛影"], ["johor-bahru", "新山", "JOHOR BAHRU", "红墙庙宇与石像"], ["vatican", "梵蒂冈", "VATICAN CITY", "石柱雕像与山墙"],
  ["whitehaven", "白天堂海滩", "WHITEHAVEN BEACH", "白沙浅滩与碧海"], ["rome", "罗马", "ROME", "古柱残墙与绿树"], ["moscow", "莫斯科", "MOSCOW", "彩色穹顶与尖塔"],
  ["salzburg", "萨尔茨堡", "SALZBURG", "河上长桥与山堡"], ["sarajevo", "萨拉热窝", "SARAJEVO", "石拱桥与河岸楼房"], ["sihanoukville", "西哈努克市", "SIHANOUKVILLE", "心形木架与沙滩"],
  ["belgrade", "贝尔格莱德", "BELGRADE", "草坪旗阵与白楼"], ["phnom-penh", "金边", "PHNOM PENH", "金色屋脊与尖塔"],
].map(([id, title, destination, scene]) => ({
  id, title, destination, scene,
  fullImage: `/images/postcard-display/${id}.webp`,
  image: `/images/postcards/${id}.webp`,
}));
