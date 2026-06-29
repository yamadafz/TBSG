const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'stores.json');

// 初始模拟数据
const MOCK_DATA = [
  {
    id: '1',
    name: '川味轩火锅店',
    address: '北京市朝阳区建国路88号',
    lng: 116.472,
    lat: 39.921,
    category: '火锅',
    openDate: '2024-11-15',
    owner: '张伟',
    phone: '13800138001',
    source: 'manual',
    license: {
      no: '91110105MA01XXXX1X',
      name: '北京川味轩餐饮管理有限公司',
      type: '有限责任公司',
      regDate: '2024-10-20',
      scope: '餐饮服务；食品销售；餐饮管理'
    }
  },
  {
    id: '2',
    name: '茶百道（国贸店）',
    address: '北京市朝阳区光华路9号',
    lng: 116.461,
    lat: 39.910,
    category: '奶茶饮品',
    openDate: '2024-12-01',
    owner: '李敏',
    phone: '13900139002',
    source: 'manual',
    license: {
      no: '91110105MA02XXXX2X',
      name: '北京茶百道饮品有限公司国贸分公司',
      type: '有限责任公司分公司',
      regDate: '2024-11-10',
      scope: '饮品制售；预包装食品销售'
    }
  },
  {
    id: '3',
    name: '烤肉大叔',
    address: '北京市海淀区中关村大街27号',
    lng: 116.316,
    lat: 39.982,
    category: '烧烤',
    openDate: '2024-12-10',
    owner: '王强',
    phone: '13700137003',
    source: 'manual',
    license: {
      no: '91110108MA03XXXX3X',
      name: '北京烤肉大叔餐饮店',
      type: '个体工商户',
      regDate: '2024-11-28',
      scope: '烧烤制售；酒水销售'
    }
  },
  {
    id: '4',
    name: '鲜语甜品工坊',
    address: '北京市西城区西单北大街120号',
    lng: 116.374,
    lat: 39.913,
    category: '甜品烘焙',
    openDate: '2024-12-20',
    owner: '陈佳',
    phone: '13600136004',
    source: 'manual',
    license: {
      no: '91110102MA04XXXX4X',
      name: '北京鲜语甜品有限公司',
      type: '有限责任公司',
      regDate: '2024-12-05',
      scope: '糕点制售；烘焙食品制售；预包装食品销售'
    }
  },
  {
    id: '5',
    name: '一兰拉面（三里屯店）',
    address: '北京市朝阳区三里屯路19号',
    lng: 116.454,
    lat: 39.933,
    category: '日韩料理',
    openDate: '2025-01-05',
    owner: '佐藤健太',
    phone: '010-65001234',
    source: 'manual',
    license: {
      no: '91110105MA05XXXX5X',
      name: '北京一兰餐饮有限公司三里屯分店',
      type: '有限责任公司分公司',
      regDate: '2024-12-15',
      scope: '日式餐饮服务；食品销售'
    }
  },
  {
    id: '6',
    name: '老乡鸡（望京店）',
    address: '北京市朝阳区望京街10号',
    lng: 116.480,
    lat: 39.993,
    category: '快餐',
    openDate: '2025-01-10',
    owner: '束从轩',
    phone: '13500135006',
    source: 'manual',
    license: {
      no: '91110105MA06XXXX6X',
      name: '北京老乡鸡餐饮有限公司望京分店',
      type: '有限责任公司分公司',
      regDate: '2024-12-28',
      scope: '中式快餐服务；预包装食品销售；食品销售'
    }
  },
  {
    id: '7',
    name: '必胜客（五道口店）',
    address: '北京市海淀区成府路35号',
    lng: 116.338,
    lat: 39.992,
    category: '西餐',
    openDate: '2025-01-15',
    owner: '赵明',
    phone: '010-82501234',
    source: 'manual',
    license: {
      no: '91110108MA07XXXX7X',
      name: '北京百胜餐饮有限公司五道口分店',
      type: '有限责任公司分公司',
      regDate: '2025-01-02',
      scope: '西式餐饮服务；饮品制售；食品销售'
    }
  },
  {
    id: '8',
    name: '湘菜馆·辣妹子',
    address: '北京市丰台区丰台路68号',
    lng: 116.287,
    lat: 39.858,
    category: '中餐',
    openDate: '2025-01-20',
    owner: '刘芳',
    phone: '13400134008',
    source: 'manual',
    license: {
      no: '91110106MA08XXXX8X',
      name: '北京辣妹子湘菜餐饮有限公司',
      type: '有限责任公司',
      regDate: '2025-01-08',
      scope: '中式餐饮服务；酒水销售；食品销售'
    }
  }
];

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('读取数据文件失败:', e);
  }
  // 首次运行，写入模拟数据
  saveData(MOCK_DATA);
  return MOCK_DATA;
}

function saveData(stores) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(stores, null, 2), 'utf-8');
}

function getStores(filters = {}) {
  let stores = loadData();

  if (filters.keyword) {
    const kw = filters.keyword.toLowerCase();
    stores = stores.filter(s =>
      s.name.toLowerCase().includes(kw) ||
      s.address.toLowerCase().includes(kw) ||
      s.category.toLowerCase().includes(kw) ||
      (s.owner && s.owner.toLowerCase().includes(kw))
    );
  }

  if (filters.category) {
    stores = stores.filter(s => s.category === filters.category);
  }

  // 城市筛选
  if (filters.city) {
    stores = stores.filter(s => s.address && s.address.includes(filters.city));
  }

  // 区域筛选
  if (filters.district) {
    stores = stores.filter(s => s.address && s.address.includes(filters.district));
  }

  if (filters.sort === 'name') {
    stores.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
  } else {
    // 默认按开业日期降序
    stores.sort((a, b) => new Date(b.openDate || 0) - new Date(a.openDate || 0));
  }

  return stores;
}

function addStore(store) {
  const stores = loadData();
  store.id = Date.now().toString();
  stores.push(store);
  saveData(stores);
  return store;
}

function updateStore(updated) {
  const stores = loadData();
  const idx = stores.findIndex(s => s.id === updated.id);
  if (idx !== -1) {
    stores[idx] = { ...stores[idx], ...updated };
    saveData(stores);
    return stores[idx];
  }
  return null;
}

function deleteStore(id) {
  let stores = loadData();
  stores = stores.filter(s => s.id !== id);
  saveData(stores);
  return true;
}

module.exports = { getStores, addStore, updateStore, deleteStore };
