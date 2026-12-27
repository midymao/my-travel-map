export interface PlaceImage {
  src: string;
  alt: string;
  position: string;
  ratio: number;
  zoomOrigin?: string;
}

// Personal travel photographs; crop only at display time, preserving the source files.
export const placeImages: Record<string, PlaceImage> = {
  dubai: {
    src: '/images/places/dubai.jpg',
    alt: '迪拜金色相框与前景花木',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  baghdad: {
    src: '/images/places/baghdad.jpg',
    alt: '巴格达交叉双剑纪念建筑',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  istanbul: {
    src: '/images/places/istanbul.jpg',
    alt: '伊斯坦布尔清真寺与街道两旁的旗帜',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  tehran: {
    src: '/images/places/tehran.jpg',
    alt: '德黑兰自由塔与前方广场',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  'luang-prabang': {
    src: '/images/places/luang-prabang.jpg',
    alt: '琅勃拉邦的多层寺庙屋顶和庭院',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  vientiane: {
    src: '/images/places/vientiane.jpg',
    alt: '万象凯旋门与蓝天',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  fiji: {
    src: '/images/places/fiji.jpg',
    alt: '斐济海滩、近岸小船与远处岛屿',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  rome: {
    src: '/images/places/Roma.jpg',
    alt: '罗马斗兽场与前方广场',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  vatican: {
    src: '/images/places/Vatican.jpg',
    alt: '梵蒂冈圣彼得大教堂正立面的石柱与雕像',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  florence: {
    src: '/images/places/Florence.jpg',
    alt: '俯瞰佛罗伦萨城区与圣母百花大教堂穹顶',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  milan: {
    src: '/images/places/Milano.jpg',
    alt: '米兰和平门和门顶的青铜雕塑',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  munich: {
    src: '/images/places/Munchi.jpg',
    alt: '慕尼黑玛利亚广场的哥特式建筑立面',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  salzburg: {
    src: '/images/places/salzburg.jpg',
    alt: '萨尔茨堡河岸、桥梁与远处的教堂',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  vienna: {
    src: '/images/places/Vienna.jpg',
    alt: '维也纳宫殿前的花园与草坪',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  bratislava: {
    src: '/images/places/Bratislava.jpg',
    alt: '布拉迪斯拉发街头探出井盖的铜像',
    position: '50% 50%',
    ratio: 4 / 3,
    zoomOrigin: '50% 0%',
  },
  budapest: {
    src: '/images/places/Budapest.jpg',
    alt: '布达佩斯多瑙河畔的匈牙利国会大厦与倒影',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  belgrade: {
    src: '/images/places/belgrade.jpg',
    alt: '贝尔格莱德的建筑、旗杆与前方草坪',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  sarajevo: {
    src: '/images/places/Sarajevo.jpg',
    alt: '俯瞰萨拉热窝山谷中的街道与红屋顶',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  'kuala-lumpur': {
    src: '/images/places/Kuala%20Lumpur.jpg',
    alt: '吉隆坡云层下的摩天楼与绿树',
    position: '50% 50%',
    ratio: 3 / 4,
    zoomOrigin: '50% 20%',
  },
  'bandar-seri-begawan': {
    src: '/images/places/Seri%20Begawan.jpg',
    alt: '透过矩形景框望向斯里巴加湾的金色穹顶清真寺',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  'kota-kinabalu': {
    src: '/images/places/kota%20kinabalu%20.jpg',
    alt: '哥打京那巴鲁海岸、码头与近海船只',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  'johor-bahru': {
    src: '/images/places/Johor%20Bahur.jpg',
    alt: '新山庙宇的彩色屋顶、庭院与雕塑',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  'siem-reap': {
    src: '/images/places/Siem%20Reap.jpg',
    alt: '暹粒吴哥古迹的石塔、廊柱与台阶',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  sihanoukville: {
    src: '/images/places/Sihanoukville.jpg',
    alt: '西哈努克港沙滩上的心形木雕',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  'phnom-penh': {
    src: '/images/places/Phnom%20Penh.jpg',
    alt: '金边蓝天下的金色宫殿屋顶',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  auckland: {
    src: '/images/places/Auckland.jpg',
    alt: '奥克兰天空塔与港湾沿岸建筑',
    position: '50% 50%',
    ratio: 3 / 4,
  },
  sydney: {
    src: '/images/places/Sydney.jpg',
    alt: '悉尼歌剧院与海面上的渡轮',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  melbourne: {
    src: '/images/places/Melbourne.jpg',
    alt: '墨尔本旅行途中的海岸石柱、峭壁与海浪',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  adelaide: {
    src: '/images/places/adelaide.jpg',
    alt: '阿德莱德旅行中坐在树枝上的考拉',
    position: '50% 50%',
    ratio: 3 / 4,
    zoomOrigin: '50% 30%',
  },
  'great-barrier-reef': {
    src: '/images/places/Great%20Barrier%20Reef.jpg',
    alt: '大堡礁旅行中的白色沙洲、碧蓝海水与远处岛屿',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  canberra: {
    src: '/images/places/Canberra.jpg',
    alt: '堪培拉湖畔的长椅、草地与远处山上的电信塔',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  irkutsk: {
    src: '/images/places/Irkutsk.jpg',
    alt: '伊尔库茨克旅行中的湖畔摩天轮、游船与远山',
    position: '50% 50%',
    ratio: 4 / 3,
  },
  'saint-petersburg': {
    src: '/images/places/Saint%20Petersburg.jpg',
    alt: '圣彼得堡冬宫的绿色立面、雕塑与金色穹顶',
    position: '50% 50%',
    ratio: 1672 / 940,
  },
  moscow: {
    src: '/images/places/Moscow.jpg',
    alt: '莫斯科圣瓦西里大教堂的彩色穹顶',
    position: '50% 50%',
    ratio: 3 / 4,
  },
};
