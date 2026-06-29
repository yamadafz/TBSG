// 环境检测：非Electron环境下提示
if (!window.api) {
  document.addEventListener('DOMContentLoaded', () => {
    document.body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100vh;background:#1a1a2e;color:#e0e0e0;flex-direction:column;font-family:sans-serif;">
        <h1 style="color:#1890ff;margin-bottom:16px;">餐饮新店查询工具</h1>
        <p style="margin-bottom:8px;">本应用需要在 Electron 桌面环境中运行</p>
        <p style="color:#a0a0b0;font-size:14px;">请使用 <code style="background:#0f3460;padding:2px 6px;border-radius:4px;">npx electron .</code> 启动</p>
        <p style="color:#a0a0b0;font-size:14px;margin-top:4px;">或运行已构建的 <code style="background:#0f3460;padding:2px 6px;border-radius:4px;">餐饮新店查询.exe</code></p>
        <p style="color:#666;font-size:12px;margin-top:20px;">v1.1.0 | 开发者：唐子洪</p>
      </div>`;
  });
  throw new Error('非Electron环境');
}

// 全局状态
let map = null;
let markers = [];
let currentStores = [];
let selectedStoreId = null;

// 城市-区域数据
const CITY_DISTRICTS = {
  '北京': ['东城区','西城区','朝阳区','海淀区','丰台区','石景山区','通州区','顺义区','大兴区','昌平区','房山区','门头沟区','怀柔区','平谷区','密云区','延庆区'],
  '上海': ['黄浦区','徐汇区','长宁区','静安区','普陀区','虹口区','杨浦区','浦东新区','闵行区','宝山区','嘉定区','金山区','松江区','青浦区','奉贤区','崇明区'],
  '广州': ['越秀区','海珠区','荔湾区','天河区','白云区','黄埔区','花都区','番禺区','南沙区','从化区','增城区'],
  '深圳': ['罗湖区','福田区','南山区','宝安区','龙岗区','盐田区','龙华区','坪山区','光明区'],
  '成都': ['锦江区','青羊区','金牛区','武侯区','成华区','龙泉驿区','青白江区','新都区','温江区','双流区','郫都区','新津区'],
  '杭州': ['上城区','拱墅区','西湖区','滨江区','萧山区','余杭区','临平区','钱塘区','富阳区','临安区'],
  '武汉': ['江岸区','江汉区','硚口区','汉阳区','武昌区','青山区','洪山区','东西湖区','蔡甸区','江夏区','黄陂区','新洲区'],
  '南京': ['玄武区','秦淮区','建邺区','鼓楼区','浦口区','栖霞区','雨花台区','江宁区','六合区','溧水区','高淳区'],
  '重庆': ['渝中区','大渡口区','江北区','沙坪坝区','九龙坡区','南岸区','北碚区','渝北区','巴南区','万州区','涪陵区'],
  '西安': ['新城区','碑林区','莲湖区','灞桥区','未央区','雁塔区','阎良区','临潼区','长安区','高陵区','鄠邑区'],
  '长沙': ['芙蓉区','天心区','岳麓区','开福区','雨花区','望城区','长沙县','浏阳市','宁乡市'],
  '天津': ['和平区','河东区','河西区','南开区','河北区','红桥区','东丽区','西青区','津南区','北辰区','武清区','宝坻区','滨海新区'],
  '苏州': ['姑苏区','虎丘区','吴中区','相城区','吴江区','昆山市','常熟市','张家港市','太仓市'],
  '郑州': ['中原区','二七区','管城回族区','金水区','上街区','惠济区','中牟县','巩义市','荥阳市','新密市','新郑市','登封市'],
  '东莞': ['莞城街道','东城街道','南城街道','万江街道','石碣镇','石龙镇','茶山镇','石排镇','企石镇','横沥镇','桥头镇','谢岗镇','东坑镇','常平镇','寮步镇','樟木头镇','大朗镇','黄江镇','清溪镇','塘厦镇','凤岗镇','大岭山镇','长安镇','虎门镇','厚街镇','沙田镇','道滘镇','洪梅镇','麻涌镇','望牛墩镇','中堂镇','高埗镇','松山湖']
};

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
  initMap();
  await loadStores();
  bindEvents();
  // 启动时自动定位
  doLocate();
  // 加载缓存的企业数据到地图
  loadCachedCompanies();
});

// 启动时加载缓存的企业到列表和地图
// 渲染缓存卡片（分片渲染）
function renderCacheCards(items, start, end) {
  return items.slice(start, end).map((item, i) => {
    const idx = start + i;
    const regDateStr = item.regDate
      ? (item._isNew ? `<span style="color:#52c41a;font-weight:600;">成立：${item.regDate} (新店!)</span>` : `<span>成立：${item.regDate}</span>`)
      : '';
    return `
    <div class="store-card ${item._isNew ? 'new-store' : ''}" data-nearby-idx="${idx}">
      <div class="store-card-header">
        <span class="store-card-name">${item._isNew ? '🆕 ' : ''}${escapeHtml(item.name || '')}</span>
        <span class="store-card-badge" style="background:${item._isNew ? '#52c41a' : '#888'};">餐饮</span>
      </div>
      <div class="store-card-info">
        <span class="reg-date-cell">${regDateStr}</span>
        <span class="addr-cell">${item.address ? '地址：' + escapeHtml(item.address) : ''}</span>
        ${item.legalPerson ? `<span>法人：${escapeHtml(item.legalPerson)}</span>` : ''}
      </div>
    </div>`;
  }).join('');
}

async function loadCachedCompanies() {
  if (!map) return;
  try {
    const cached = await window.api.cacheGetAll();
    if (!cached || cached.length === 0) return;

    // 过滤掉无效数据（没名称或没成立日期的）
    const validCached = cached.filter(item => item.name && item.regDate);
    if (validCached.length === 0) return;

    const newStoreDays = await getNewStoreDays();
    const threshold = Date.now() - newStoreDays * 24 * 3600 * 1000;

    // 标记新店
    validCached.forEach(item => {
      if (item.regDate) {
        const regTime = new Date(item.regDate).getTime();
        item._isNew = regTime > threshold;
      }
    });

    // 按成立日期降序排序
    validCached.sort((a, b) => {
      const da = a.regDate ? new Date(a.regDate).getTime() : 0;
      const db = b.regDate ? new Date(b.regDate).getTime() : 0;
      return db - da;
    });

    // 渲染到左侧列表
    window._nearbyPois = validCached;
    window._allCachedData = validCached; // 保存完整列表供搜索用
    const container = document.getElementById('storeList');
    const newCount = validCached.filter(i => i._isNew).length;

    container.innerHTML = `
      <div style="padding:10px 12px;border-bottom:1px solid var(--border-color);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <span style="font-size:13px;color:#888;font-weight:600;">缓存数据 (${validCached.length}家，${newCount}家新店)</span>
          <button class="btn btn-cancel" id="clearCachedListBtn" style="padding:3px 8px;font-size:11px;">清除</button>
        </div>
        <div style="display:flex;gap:6px;margin-bottom:6px;">
          <button class="btn btn-success" id="filterNewBtn" style="padding:3px 8px;font-size:11px;flex:1;">筛选新店</button>
          <button class="btn btn-cancel" id="toggleMarkersBtn" style="padding:3px 8px;font-size:11px;flex:1;">隐藏标点</button>
        </div>
      </div>
      ${renderCacheCards(validCached, 0, 100)}
    `;

    // 滚动加载更多
    if (validCached.length > 100) {
      const loadMoreBtn = document.createElement('div');
      loadMoreBtn.id = 'loadMoreBtn';
      loadMoreBtn.style.cssText = 'text-align:center;padding:12px;color:var(--text-secondary);cursor:pointer;font-size:13px;';
      loadMoreBtn.textContent = `加载更多（已显示100/${validCached.length}）`;
      loadMoreBtn.addEventListener('click', () => {
        loadMoreBtn.remove();
        const moreHtml = renderCacheCards(validCached, 100, validCached.length);
        container.insertAdjacentHTML('beforeend', moreHtml);
      });
      container.appendChild(loadMoreBtn);
    }

    // 事件由全局委托 globalStoreListClick 统一处理
    showingCachedList = true;

    // 填充区域下拉筛选
    populateDistrictFilter();

    // 使用标记聚合（MarkerCluster）提升大量标记的性能
    const withCoords = validCached.filter(i => i.lng && i.lat);
    if (withCoords.length > 0) {
      loadCachedMarkersToMap(withCoords, validCached);
      showLocateStatus(`已加载 ${withCoords.length} 个标记（${validCached.length - withCoords.length} 条待定位）`, 3000);
    }
  } catch (e) {}
}

// 筛选新店点击处理 - 用内联输入框替代prompt
function filterNewStoreClick() {
  const container = document.getElementById('storeList');
  // 在列表顶部插入输入框
  const existingInput = document.getElementById('filterMonthsInput');
  if (existingInput) {
    existingInput.focus();
    return;
  }

  const header = container.querySelector('div:first-child');
  const inputDiv = document.createElement('div');
  inputDiv.id = 'filterInputArea';
  inputDiv.style.cssText = 'padding:8px 12px;border-bottom:1px solid var(--border-color);display:flex;gap:6px;align-items:center;';
  inputDiv.innerHTML = `
    <input type="number" id="filterMonthsInput" value="2" min="1" max="24" style="width:50px;padding:4px 8px;border:1px solid var(--border-color);border-radius:4px;background:var(--bg-input);color:var(--text-primary);font-size:13px;" />
    <span style="font-size:12px;color:var(--text-secondary);">个月内</span>
    <button class="btn btn-success" id="doFilterBtn" style="padding:3px 10px;font-size:11px;">确定</button>
    <button class="btn btn-cancel" id="cancelFilterBtn" style="padding:3px 10px;font-size:11px;">取消</button>
  `;

  header.after(inputDiv);

  document.getElementById('doFilterBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const m = parseInt(document.getElementById('filterMonthsInput').value) || 2;
    inputDiv.remove();
    filterCachedByMonths(window._allCachedData, m);
  });

  document.getElementById('cancelFilterBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    inputDiv.remove();
  });

  document.getElementById('filterMonthsInput').focus();
}

// 按月数筛选新店
function filterCachedByMonths(allItems, months) {
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  const cutoffTime = cutoff.getTime();

  const filtered = allItems.filter(item => {
    if (!item.regDate) return false;
    return new Date(item.regDate).getTime() > cutoffTime;
  });

  filtered.forEach(item => { item._isNew = true; });
  filtered.sort((a, b) => new Date(b.regDate).getTime() - new Date(a.regDate).getTime());

  // 更新地图标记：只显示筛选结果中有坐标的
  updateMapMarkersForFilter(filtered);

  window._nearbyPois = filtered;
  const container = document.getElementById('storeList');

  container.innerHTML = `
    <div style="padding:10px 12px;border-bottom:1px solid var(--border-color);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:13px;color:#52c41a;font-weight:600;">${months}个月内新店 (${filtered.length}家)</span>
        <button class="btn btn-danger" id="showAllCachedBtn" style="padding:3px 8px;font-size:11px;">取消筛选</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:6px;">
        <button class="btn btn-success" id="filterNewBtn2" style="padding:3px 8px;font-size:11px;flex:1;">重新筛选</button>
        <button class="btn btn-cancel" id="toggleMarkersBtn2" style="padding:3px 8px;font-size:11px;flex:1;">隐藏标点</button>
      </div>
    </div>
    ${filtered.map((item, idx) => `
      <div class="store-card new-store" data-nearby-idx="${idx}">
        <div class="store-card-header">
          <span class="store-card-name">🆕 ${escapeHtml(item.name || '')}</span>
          <span class="store-card-badge" style="background:#52c41a;">新店</span>
        </div>
        <div class="store-card-info">
          <span style="color:#52c41a;font-weight:600;">成立：${item.regDate}</span>
          <span class="addr-cell">${item.address ? '地址：' + escapeHtml(item.address) : ''}</span>
          ${item.legalPerson ? `<span>法人：${escapeHtml(item.legalPerson)}</span>` : ''}
          ${item.status ? `<span>状态：${escapeHtml(item.status)}</span>` : ''}
        </div>
      </div>
    `).join('')}
  `;
  // 事件由全局委托处理
}

// 筛选后更新地图标记（只显示筛选结果中有坐标的）
function updateMapMarkersForFilter(items) {
  if (!cachedCluster) return;
  const withCoords = items.filter(i => i.lng && i.lat);
  const points = withCoords.map((item, i) => ({
    lnglat: [item.lng, item.lat],
    name: item.name,
    _isNew: true,
    _idx: i
  }));
  cachedClusterData = points;
  cachedCluster.setData(points);
}

// 恢复地图标记为全部缓存数据
function restoreAllMapMarkers() {
  if (!cachedCluster || !window._allCachedData) return;
  const withCoords = window._allCachedData.filter(i => i.lng && i.lat);
  const points = withCoords.map((item, i) => ({
    lnglat: [item.lng, item.lat],
    name: item.name,
    _isNew: item._isNew,
    _idx: window._allCachedData.indexOf(item)
  }));
  cachedClusterData = points;
  cachedCluster.setData(points);
}

// 隐藏/显示地图标点
function toggleCachedMarkers() {
  markersVisible = !markersVisible;

  if (cachedCluster) {
    if (markersVisible) {
      // 重新设置数据显示
      cachedCluster.setData(cachedClusterData || []);
    } else {
      // 清空数据隐藏
      cachedCluster.setData([]);
    }
  }

  // 单独标记
  cachedMarkers.forEach(m => {
    if (markersVisible) m.show();
    else m.hide();
  });

  const btn = document.getElementById('toggleMarkersBtn') || document.getElementById('toggleMarkersBtn2');
  if (btn) btn.textContent = markersVisible ? '隐藏标点' : '显示标点';
}

// 点击缓存列表卡片 - 即时地理编码并定位
async function handleCachedListClick(e) {
  // 忽略按钮点击
  if (e.target.closest('button')) return;
  const card = e.target.closest('.store-card');
  if (!card) return;

  const idx = parseInt(card.dataset.nearbyIdx);
  const item = window._nearbyPois && window._nearbyPois[idx];
  if (!item) return;

  // 如果已有坐标，直接定位
  if (item.lng && item.lat) {
    map.setZoomAndCenter(18, [item.lng, item.lat]);
    return;
  }

  // 如果有地址，即时地理编码
  if (item.address) {
    showLocateStatus('正在定位...');
    const amapKey = getAmapKey();
    try {
      const geoData = await fetchJson(`https://restapi.amap.com/v3/geocode/geo?key=${amapKey}&address=${encodeURIComponent(item.address)}&output=json`);
      if (geoData.status === '1' && geoData.geocodes && geoData.geocodes[0]) {
        const loc = geoData.geocodes[0].location.split(',');
        item.lng = parseFloat(loc[0]);
        item.lat = parseFloat(loc[1]);
        map.setZoomAndCenter(18, [item.lng, item.lat]);

        // 添加标记并缓存坐标
        addCachedMarker(item, idx);
        await window.api.saveCoords(item.name, item.lng, item.lat);

        showLocateStatus(`已定位：${item.name}`, 2000);
      } else {
        showLocateStatus('无法定位该地址', 2000);
      }
    } catch (e) {
      showLocateStatus('定位失败', 2000);
    }
  }
}

// 后台批量地理编码缓存数据
async function geocodeCachedItems(items) {
  const amapKey = getAmapKey();
  const needGeocode = items.filter(i => i.address && !i.lng);

  // 已有坐标的直接在地图上标记
  const withCoords = items.filter(i => i.lng && i.lat);
  withCoords.forEach((item) => {
    const itemIdx = items.indexOf(item);
    addCachedMarker(item, itemIdx);
  });

  if (withCoords.length > 0) {
    showLocateStatus(`已从缓存加载 ${withCoords.length} 个地图标记，正在处理剩余 ${needGeocode.length} 条...`);
  }

  let markedCount = withCoords.length;
  for (let i = 0; i < needGeocode.length; i++) {
    const item = needGeocode[i];
    try {
      const geoData = await fetchJson(`https://restapi.amap.com/v3/geocode/geo?key=${amapKey}&address=${encodeURIComponent(item.address)}&output=json`);
      if (geoData.status === '1' && geoData.geocodes && geoData.geocodes[0]) {
        const loc = geoData.geocodes[0].location.split(',');
        item.lng = parseFloat(loc[0]);
        item.lat = parseFloat(loc[1]);

        // 写回缓存（保存坐标）
        await window.api.saveCoords(item.name, item.lng, item.lat);

        const itemIdx = items.indexOf(item);
        addCachedMarker(item, itemIdx);
        markedCount++;
      }
    } catch (e) {}

    if ((i + 1) % 10 === 0) {
      showLocateStatus(`地图标记：${markedCount}/${items.length}（地理编码中 ${i + 1}/${needGeocode.length}）`);
    }
  }

  if (markedCount > 0) {
    showLocateStatus(`已标记 ${markedCount} 家企业到地图`, 3000);
  }
}

// 使用 MarkerCluster 加载缓存标记到地图（高性能）
function loadCachedMarkersToMap(items, allItems) {
  if (cachedCluster) {
    cachedCluster.setMap(null);
    cachedCluster = null;
  }

  const points = items.map(item => ({
    lnglat: [item.lng, item.lat],
    name: item.name,
    _isNew: item._isNew,
    _idx: allItems.indexOf(item)
  }));

  cachedClusterData = points;
  cachedCluster = new AMap.MarkerCluster(map, points, {
    gridSize: 40,
    maxZoom: 16,
    renderMarker: function(context) {
      const item = context.data[0];
      const color = item._isNew ? '#52c41a' : '#1890ff';
      context.marker.setLabel({
        content: `<div style="background:${color};color:#fff;padding:1px 4px;border-radius:3px;font-size:9px;white-space:nowrap;max-width:90px;overflow:hidden;text-overflow:ellipsis;">${item.name ? item.name.substring(0, 8) : ''}</div>`,
        direction: 'top'
      });
      // 点击标记定位到列表卡片（用名称匹配，避免索引错位）
      context.marker.on('click', () => {
        // 先确保列表完全展开
        const loadMoreBtn = document.getElementById('loadMoreBtn');
        if (loadMoreBtn) loadMoreBtn.click();

        setTimeout(() => {
          // 用名称在当前列表中查找对应卡片
          const allCards = document.querySelectorAll('#storeList .store-card');
          let targetCard = null;
          for (const card of allCards) {
            const nameEl = card.querySelector('.store-card-name');
            if (nameEl && nameEl.textContent.includes(item.name)) {
              targetCard = card;
              break;
            }
          }
          if (targetCard) {
            targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            targetCard.style.borderColor = '#1890ff';
            setTimeout(() => { targetCard.style.borderColor = ''; }, 2000);
          }
        }, 100);
        map.setZoomAndCenter(18, item.lnglat);
      });
    }
  });
}

// 添加单个缓存标记到地图（用于即时地理编码后）
function addCachedMarker(item, listIdx) {
  if (!item.lng || !item.lat) return;
  const markerColor = item._isNew ? '#52c41a' : '#888';
  const marker = new AMap.Marker({
    position: [item.lng, item.lat],
    label: {
      content: `<div style="background:${markerColor};color:#fff;padding:1px 5px;border-radius:3px;font-size:9px;white-space:nowrap;max-width:100px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.name ? item.name.substring(0, 10) : '')}</div>`,
      direction: 'top'
    }
  });

  // 点击地图标记 → 滚动到对应卡片
  marker.on('click', () => {
    const card = document.querySelector(`[data-nearby-idx="${listIdx}"]`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
      // 高亮闪烁
      card.style.borderColor = '#1890ff';
      setTimeout(() => { card.style.borderColor = ''; }, 2000);
    }
    map.setZoomAndCenter(16, [item.lng, item.lat]);
  });

  cachedMarkers.push(marker);
  map.add(marker);
}

// 初始化高德地图
function initMap() {
  try {
    map = new AMap.Map('mapContainer', {
      zoom: 11,
      center: [116.397, 39.908],
      mapStyle: 'amap://styles/dark',
      viewMode: '2D'
    });

    // 点击地图：自动搜索附近餐饮商家
    map.on('click', handleMapClickWrapper);
  } catch (e) {
    document.getElementById('mapContainer').innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100%;color:#a0a0b0;flex-direction:column;">
        <p style="font-size:18px;margin-bottom:10px;">地图加载中...</p>
        <p style="font-size:13px;">请确保已配置高德地图API Key</p>
        <p style="font-size:13px;margin-top:5px;">在 index.html 中替换 YOUR_AMAP_KEY</p>
      </div>
    `;
  }
}

// 点击地图搜索附近餐饮
let clickSearchMarker = null;
let clickSearchCircle = null;
let nearbyMarkers = [];
let cachedMarkers = []; // 启动时加载的缓存标记（不随搜索清除）
let cachedCluster = null; // 标记聚合
let cachedClusterData = null; // 聚合数据备份
let showingCachedList = false; // 是否正在显示缓存列表
let markersVisible = true;

async function handleMapClick(e) {
  const lng = e.lnglat.getLng();
  const lat = e.lnglat.getLat();

  // 显示点击位置标记
  if (clickSearchMarker) map.remove(clickSearchMarker);
  clickSearchMarker = new AMap.Marker({
    position: [lng, lat],
    content: '<div style="width:18px;height:18px;background:#ff4d4f;border:3px solid #fff;border-radius:50%;box-shadow:0 0 8px rgba(255,77,79,0.6);"></div>',
    offset: new AMap.Pixel(-9, -9),
    zIndex: 150
  });
  map.add(clickSearchMarker);

  showLocateStatus('正在获取区域信息...');

  // 逆地理编码获取精确区域名称（街道/镇级别）
  const amapKey = getAmapKey();
  try {
    const geoData = await window.api.regeo(amapKey, lng, lat);
    if (geoData.status === '1' && geoData.regeocode) {
      const comp = geoData.regeocode.addressComponent;
      const city = comp.city || comp.province || '';
      const district = comp.district || '';
      const township = comp.township || ''; // 街道/镇
      const adcode = comp.adcode || ''; // 6位行政区划代码

      // 搜索关键词：用 城市+区+街道 精确到街道级别
      let searchRegion = city + district;
      if (township) {
        searchRegion = city + district + township;
      }

      await searchRestaurantsByTyc(searchRegion, lng, lat, district + (township || ''), adcode);
    } else {
      showLocateStatus('无法获取该位置的区域信息', 3000);
    }
  } catch (err) {
    console.error('逆地理编码失败:', err);
    showLocateStatus('获取区域信息失败', 3000);
  }
}

// 通过天眼查搜索区域内的餐饮企业
async function searchRestaurantsByTyc(region, lng, lat, displayName, adcode) {
  const tycStatus = await window.api.tycCheckLogin();
  if (!tycStatus.loggedIn) {
    showLocateStatus('请先在设置中配置天眼查 API Key', 3000);
    return;
  }

  const label = displayName || region;
  showLocateStatus(`正在搜索 ${label} 的餐饮企业（行业精确匹配）...`);

  // 清除旧标记
  nearbyMarkers.forEach(m => map.remove(m));
  nearbyMarkers = [];
  if (clickSearchCircle) map.remove(clickSearchCircle);

  try {
    // 搜索5页 = 最多100条
    const result = await window.api.tycSearchRegion(region, 10, adcode);

    if (result && result.length > 0) {
      const newStoreDays = await getNewStoreDays();
      const threshold = Date.now() - newStoreDays * 24 * 3600 * 1000;

      // 标记新店
      result.forEach(item => {
        if (item.regDate) {
          const regTime = new Date(item.regDate).getTime();
          item._isNew = regTime > threshold;
        }
      });

      // 按成立日期降序排序（新的排前面）
      result.sort((a, b) => {
        const da = a.regDate ? new Date(a.regDate).getTime() : 0;
        const db = b.regDate ? new Date(b.regDate).getTime() : 0;
        return db - da;
      });

      const newCount = result.filter(i => i._isNew).length;
      showLocateStatus(`找到 ${result.length} 家餐饮企业，${newCount} 家为新店，正在获取地址...`);

      // 渲染列表
      renderTycResults(result, label);

      // 异步获取地址并在地图上标记
      fetchAddressesAndMark(result, lng, lat);
    } else {
      showLocateStatus('该区域未找到餐饮企业', 3000);
    }
  } catch (err) {
    console.error('天眼查搜索失败:', err);
    showLocateStatus('搜索失败: ' + (err.message || ''), 3000);
  }
}

// 批量获取企业地址并在地图上标记（带缓存）
async function fetchAddressesAndMark(companies, centerLng, centerLat) {
  const amapKey = getAmapKey();
  let markedCount = 0;
  let cachedCount = 0;

  // 先批量检查缓存
  const names = companies.map(c => c.name);
  const cachedData = await window.api.cacheCheckBatch(names);

  for (let i = 0; i < companies.length; i++) {
    const item = companies[i];

    try {
      // 优先使用缓存中的地址
      let address = '';
      const cached = cachedData[item.name];
      if (cached && cached.address) {
        address = cached.address;
        cachedCount++;
      } else {
        address = await window.api.tycGetAddress(item.name);
      }

      if (address) {
        item.address = address;
        // 更新列表中的地址显示
        const addrEl = document.querySelector(`[data-nearby-idx="${i}"] .addr-cell`);
        if (addrEl) addrEl.textContent = '地址：' + address;

        // 地理编码获取坐标
        const geoData = await fetchJson(`https://restapi.amap.com/v3/geocode/geo?key=${amapKey}&address=${encodeURIComponent(address)}&output=json`);
        if (geoData.status === '1' && geoData.geocodes && geoData.geocodes[0]) {
          const loc = geoData.geocodes[0].location.split(',');
          const mLng = parseFloat(loc[0]);
          const mLat = parseFloat(loc[1]);
          item.lng = mLng;
          item.lat = mLat;

          const markerColor = item._isNew ? '#52c41a' : '#f5a623';
          const marker = new AMap.Marker({
            position: [mLng, mLat],
            label: {
              content: `<div style="background:${markerColor};color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;">${item._isNew ? '🆕' : ''}${escapeHtml(item.name.substring(0, 15))}</div>`,
              direction: 'top'
            }
          });
          nearbyMarkers.push(marker);
          map.add(marker);
          markedCount++;
        }
      } else {
        const addrEl = document.querySelector(`[data-nearby-idx="${i}"] .addr-cell`);
        if (addrEl) addrEl.textContent = '地址：未获取到';
      }
    } catch (e) {}

    if ((i + 1) % 5 === 0) {
      showLocateStatus(`已处理 ${i + 1}/${companies.length}（${cachedCount}条来自缓存），${markedCount} 家已标记`);
    }
  }

  showLocateStatus(`完成：${markedCount} 家已标记（${cachedCount} 条使用缓存）`, 5000);

  if (nearbyMarkers.length > 0) {
    map.setFitView(nearbyMarkers, false, [50, 50, 50, 380]);
  }
}

// fetch JSON helper (通过高德REST API，不走主进程)
async function fetchJson(url) {
  const resp = await fetch(url);
  return resp.json();
}

// 渲染天眼查搜索结果
function renderTycResults(companies, region) {
  showingCachedList = false; // 新搜索结果覆盖缓存列表
  const container = document.getElementById('storeList');
  window._nearbyPois = companies;

  container.innerHTML = `
    <div style="padding:10px 12px;border-bottom:1px solid var(--border-color);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:13px;color:#f5a623;font-weight:600;">${region} 餐饮 (${companies.length}家)</span>
        <button class="btn btn-cancel" id="clearNearbyBtn" style="padding:3px 8px;font-size:11px;">返回列表</button>
      </div>
      <p style="font-size:11px;color:var(--text-secondary);">数据来源：天眼查 | 按成立日期降序排列</p>
    </div>
    ${companies.map((item, idx) => {
      const regDateStr = item.regDate
        ? (item._isNew ? `<span style="color:#52c41a;font-weight:600;">成立：${item.regDate} (新店!)</span>` : `<span>成立：${item.regDate}</span>`)
        : '<span style="color:var(--text-secondary);">成立日期：未知</span>';
      return `
      <div class="store-card ${item._isNew ? 'new-store' : ''}" data-nearby-idx="${idx}">
        <div class="store-card-header">
          <span class="store-card-name">${item._isNew ? '🆕 ' : ''}${escapeHtml(item.name)}</span>
          <span class="store-card-badge" style="background:${item._isNew ? '#52c41a' : '#f5a623'};">餐饮</span>
        </div>
        <div class="store-card-info">
          <span class="reg-date-cell">${regDateStr}</span>
          <span class="addr-cell" style="color:var(--text-secondary);">地址：获取中...</span>
          ${item.legalPerson ? `<span>法人：${escapeHtml(item.legalPerson)}</span>` : ''}
          ${item.regCapital ? `<span>注册资本：${escapeHtml(item.regCapital)}</span>` : ''}
          ${item.status ? `<span>状态：${escapeHtml(item.status)}</span>` : ''}
        </div>
        <div class="store-card-source">
          <span class="source-badge badge-gsxt">天眼查</span>
          ${item._isNew ? '<span class="source-badge" style="background:#52c41a;color:#fff;">新店</span>' : ''}
        </div>
        <div class="store-card-actions">
          <button class="btn btn-success btn-import-nearby" data-nearby-idx="${idx}">导入</button>
        </div>
      </div>
    `}).join('')}
  `;

  // 绑定事件
  // 事件由全局委托处理
}

// 搜索点击位置附近的餐饮商家
async function searchNearbyRestaurants(lng, lat) {
  showLocateStatus('正在搜索附近餐饮商家...');

  // 清除上次搜索的标记
  nearbyMarkers.forEach(m => map.remove(m));
  nearbyMarkers = [];

  const amapKey = getAmapKey();

  try {
    // 搜索2km范围，最多4页=100条
    const result = await window.api.searchNearby(amapKey, lng, lat, 2000, '', 4);

    if (result.status === '1' && result.pois && result.pois.length > 0) {
      const pois = result.pois;

      showLocateStatus(`找到 ${pois.length} 家，正在查询工商信息...`);

      // 在地图上标记搜索到的商家
      pois.forEach((poi) => {
        if (!poi.location) return;
        const [poiLng, poiLat] = poi.location.split(',').map(Number);
        const marker = new AMap.Marker({
          position: [poiLng, poiLat],
          label: {
            content: `<div style="background:#ff7a45;color:#fff;padding:2px 6px;border-radius:4px;font-size:10px;white-space:nowrap;max-width:120px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(poi.name)}</div>`,
            direction: 'top'
          }
        });

        marker.on('click', () => showNearbyPoiDetail(poi));
        nearbyMarkers.push(marker);
        map.add(marker);
      });

      // 先渲染列表（显示"查询中..."状态）
      renderNearbyResults(pois, lng, lat);

      // 自动批量查询工商注册信息（逐个查询，避免并发过高）
      await queryBusinessInfoForPois(pois);

    } else {
      showLocateStatus('该区域附近未找到餐饮商家', 3000);
    }
  } catch (err) {
    console.error('附近搜索失败:', err);
    showLocateStatus('搜索失败，请重试', 3000);
  }
}

// 批量查询POI的工商注册信息
async function queryBusinessInfoForPois(pois) {
  let queriedCount = 0;
  let newCount = 0;
  const newStoreDays = await getNewStoreDays();
  const threshold = Date.now() - newStoreDays * 24 * 3600 * 1000;

  for (let i = 0; i < pois.length; i++) {
    const poi = pois[i];
    try {
      const info = await window.api.queryBusinessInfo(poi.name);
      if (info && info.regDate) {
        poi._bizInfo = info;
        queriedCount++;

        // 判断是否是新开（在设定天数内注册）
        const regTime = new Date(info.regDate).getTime();
        if (regTime > threshold) {
          poi._isNew = true;
          newCount++;
        }

        // 更新对应卡片的注册时间显示
        updateNearbyCardRegDate(i, info, threshold);
      }
    } catch (e) {}

    if ((i + 1) % 5 === 0) {
      showLocateStatus(`已查询 ${i + 1}/${pois.length} 家工商信息...`);
    }
  }

  showLocateStatus(`查询完成：${queriedCount}家有注册信息，${newCount}家为${newStoreDays}天内新开`, 5000);

  // 按注册日期排序，新开的排前面
  sortNearbyByRegDate(pois, threshold);
}

// 更新单个卡片的注册时间
function updateNearbyCardRegDate(idx, info, threshold) {
  const card = document.querySelector(`[data-nearby-idx="${idx}"] .reg-date-cell`);
  if (card && info.regDate) {
    const regTime = new Date(info.regDate).getTime();
    const isNew = regTime > threshold;
    card.innerHTML = isNew
      ? `<span style="color:#52c41a;font-weight:600;">注册：${info.regDate} (新店!)</span>`
      : `<span style="color:var(--text-secondary);">注册：${info.regDate}</span>`;
  }
}

// 按注册日期降序重新排列列表（新的在前）
function sortNearbyByRegDate(pois, threshold) {
  const container = document.getElementById('storeList');
  const headerEl = container.querySelector('[style*="border-bottom"]');
  if (!headerEl) return;

  // 对有注册信息的按日期降序排序
  const sorted = [...pois].sort((a, b) => {
    const dateA = a._bizInfo && a._bizInfo.regDate ? new Date(a._bizInfo.regDate).getTime() : 0;
    const dateB = b._bizInfo && b._bizInfo.regDate ? new Date(b._bizInfo.regDate).getTime() : 0;
    return dateB - dateA; // 最新的排前面
  });

  // 更新全局引用
  window._nearbyPois = sorted;

  // 重新渲染卡片（保留header）
  const cards = sorted.map((poi, idx) => {
    const info = poi._bizInfo;
    const regDateStr = info && info.regDate
      ? (poi._isNew ? `<span style="color:#52c41a;font-weight:600;">注册：${info.regDate} (新店!)</span>` : `<span>注册：${info.regDate}</span>`)
      : '<span style="color:var(--text-secondary);">注册时间：未查到</span>';

    return `
      <div class="store-card ${poi._isNew ? 'new-store' : ''}" data-nearby-idx="${idx}">
        <div class="store-card-header">
          <span class="store-card-name">${poi._isNew ? '🆕 ' : ''}${escapeHtml(poi.name)}</span>
          <span class="store-card-badge" style="background:${poi._isNew ? '#52c41a' : '#ff7a45'};">${escapeHtml(getCategoryFromType(poi.type))}</span>
        </div>
        <div class="store-card-info">
          <span>地址：${escapeHtml(poi.address || '未知')}</span>
          <span>电话：${escapeHtml(poi.tel || '未知')}</span>
          <span class="reg-date-cell">${regDateStr}</span>
          ${info && info.legalPerson ? `<span>法人：${escapeHtml(info.legalPerson)}</span>` : ''}
        </div>
        <div class="store-card-source">
          <span class="source-badge badge-amap">高德POI</span>
          ${info ? '<span class="source-badge badge-gsxt">工商公示</span>' : ''}
        </div>
        <div class="store-card-actions">
          <button class="btn btn-success btn-import-nearby" data-nearby-idx="${idx}">导入</button>
          <button class="btn btn-primary btn-locate-nearby" data-nearby-idx="${idx}">定位</button>
        </div>
      </div>
    `;
  }).join('');

  // 保留header，替换卡片内容
  const headerHtml = headerEl.outerHTML;
  container.innerHTML = headerHtml + cards;

  // 重新绑定返回按钮
  // 事件由全局委托处理
}

// 渲染附近搜索结果到左侧面板
function renderNearbyResults(pois, clickLng, clickLat) {
  const container = document.getElementById('storeList');
  container.innerHTML = `
    <div style="padding:10px 12px;border-bottom:1px solid var(--border-color);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:13px;color:#ff7a45;font-weight:600;">附近餐饮 (${pois.length}家)</span>
        <button class="btn btn-cancel" id="clearNearbyBtn" style="padding:3px 8px;font-size:11px;">返回列表</button>
      </div>
      <p style="font-size:11px;color:var(--text-secondary);line-height:1.4;">自动查询工商注册信息中，新开店铺将排到前面...</p>
    </div>
    ${pois.map((poi, idx) => `
      <div class="store-card" data-nearby-idx="${idx}">
        <div class="store-card-header">
          <span class="store-card-name">${escapeHtml(poi.name)}</span>
          <span class="store-card-badge" style="background:#ff7a45;">${escapeHtml(getCategoryFromType(poi.type))}</span>
        </div>
        <div class="store-card-info">
          <span>地址：${escapeHtml(poi.address || '未知')}</span>
          <span>电话：${escapeHtml(poi.tel || '未知')}</span>
          <span class="reg-date-cell" style="color:#faad14;">注册时间：查询中...</span>
        </div>
        <div class="store-card-source">
          <span class="source-badge badge-amap">高德POI</span>
        </div>
        <div class="store-card-actions">
          <button class="btn btn-success btn-import-nearby" data-nearby-idx="${idx}">导入</button>
          <button class="btn btn-primary btn-locate-nearby" data-nearby-idx="${idx}">定位</button>
        </div>
      </div>
    `).join('')}
  `;

  // 保存POI数据供导入使用
  window._nearbyPois = pois;

  // 绑定事件
  // 事件由全局委托处理
}

// 处理附近列表点击
function handleNearbyListClick(e) {
  const btn = e.target.closest('button');
  if (!btn) {
    // 点击卡片本身 → 定位到地图
    const card = e.target.closest('.store-card');
    if (card) {
      const idx = parseInt(card.dataset.nearbyIdx);
      const poi = window._nearbyPois && window._nearbyPois[idx];
      if (poi && poi.lng && poi.lat) {
        map.setZoomAndCenter(16, [poi.lng, poi.lat]);
      } else if (poi && poi.address) {
        // 如果有地址但没坐标，用地址提示
        showLocateStatus(`${poi.name}：${poi.address}`, 3000);
      }
    }
    return;
  }

  const idx = parseInt(btn.dataset.nearbyIdx);
  const poi = window._nearbyPois && window._nearbyPois[idx];
  if (!poi) return;

  if (btn.classList.contains('btn-import-nearby')) {
    importPoiAsStoreFromRest(poi);
    btn.textContent = '已导入';
    btn.disabled = true;
    btn.classList.remove('btn-success');
    btn.classList.add('btn-cancel');
  } else if (btn.classList.contains('btn-locate-nearby')) {
    if (poi.lng && poi.lat) {
      map.setZoomAndCenter(16, [poi.lng, poi.lat]);
    } else if (poi.location) {
      const [poiLng, poiLat] = poi.location.split(',').map(Number);
      map.setZoomAndCenter(16, [poiLng, poiLat]);
    }
  }
}

// 从REST API返回的POI数据导入为店铺
async function importPoiAsStoreFromRest(poi) {
  let lng = null, lat = null;
  if (poi.location) {
    const parts = poi.location.split(',').map(Number);
    lng = parts[0];
    lat = parts[1];
  }

  const category = getCategoryFromType(poi.type);

  const store = {
    name: poi.name,
    address: poi.address || poi.pname + poi.cityname + poi.adname,
    lng: lng,
    lat: lat,
    category: category,
    openDate: '',
    owner: '',
    phone: poi.tel || '',
    source: 'amap',
    sourceDetail: {
      poiId: poi.id,
      type: poi.type,
      fetchTime: new Date().toISOString()
    },
    license: { no: '', name: '', type: '', regDate: '', scope: '' }
  };

  await window.api.addStore(store);
}

// 显示附近POI详情（点击地图上的标记）
function showNearbyPoiDetail(poi) {
  const locStr = poi.location || '';
  const content = `
    <div class="detail-header">
      <h2>${escapeHtml(poi.name)}</h2>
      <span class="badge" style="background:#ff7a45;">${escapeHtml(getCategoryFromType(poi.type))}</span>
      <span class="source-badge badge-amap">高德POI</span>
    </div>

    <div class="detail-section">
      <h3>基本信息</h3>
      <div class="detail-row">
        <span class="detail-label">详细地址</span>
        <span class="detail-value">${escapeHtml(poi.address || '未知')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">联系电话</span>
        <span class="detail-value">${escapeHtml(poi.tel || '未知')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">类型</span>
        <span class="detail-value">${escapeHtml(poi.type || '未知')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">坐标</span>
        <span class="detail-value">${locStr || '-'}</span>
      </div>
    </div>
  `;

  document.getElementById('detailContent').innerHTML = content;
  document.getElementById('detailModal').style.display = 'flex';
}

// 从POI类型字符串推断餐饮分类
function getCategoryFromType(typeStr) {
  if (!typeStr) return '餐饮';
  const t = typeStr.toLowerCase();
  if (t.includes('火锅')) return '火锅';
  if (t.includes('烧烤') || t.includes('烤')) return '烧烤';
  if (t.includes('西餐') || t.includes('牛排') || t.includes('披萨')) return '西餐';
  if (t.includes('快餐') || t.includes('小吃')) return '快餐';
  if (t.includes('饮品') || t.includes('奶茶') || t.includes('咖啡') || t.includes('茶')) return '奶茶饮品';
  if (t.includes('甜品') || t.includes('面包') || t.includes('蛋糕') || t.includes('烘焙')) return '甜品烘焙';
  if (t.includes('日本') || t.includes('韩国') || t.includes('料理') || t.includes('寿司')) return '日韩料理';
  return '中餐';
}

// 加载店铺数据
async function loadStores(filters = {}) {
  currentStores = await window.api.getStores(filters);
  // 如果正在显示缓存列表，不覆盖左侧面板
  if (!showingCachedList) {
    renderStoreList(currentStores);
  }
  renderMapMarkers(currentStores);
}

// 获取来源徽标HTML
function getSourceBadge(source) {
  switch (source) {
    case 'amap':
      return '<span class="source-badge badge-amap">高德POI</span>';
    case 'gsxt':
      return '<span class="source-badge badge-gsxt">工商公示</span>';
    case 'manual':
    default:
      return '<span class="source-badge badge-manual">手动录入</span>';
  }
}

// 渲染店铺列表
function renderStoreList(stores) {
  const container = document.getElementById('storeList');

  if (stores.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>暂无店铺数据</p>
        <p>点击"+ 新增店铺"添加，或使用"POI搜索"从高德地图获取</p>
      </div>
    `;
    return;
  }

  container.innerHTML = stores.map(store => {
    const license = store.license || {};
    const regDateStr = license.regDate ? `<span style="color:#52c41a;">注册：${license.regDate}</span>` : '<span style="color:#faad14;">注册时间：待补充</span>';
    return `
    <div class="store-card ${store.id === selectedStoreId ? 'active' : ''}" data-id="${store.id}">
      <div class="store-card-header">
        <span class="store-card-name">${escapeHtml(store.name)}</span>
        <span class="store-card-badge">${escapeHtml(store.category)}</span>
      </div>
      <div class="store-card-info">
        <span>地址：${escapeHtml(store.address)}</span>
        <span>开业：${store.openDate || '未知'}</span>
        <span>${regDateStr}</span>
      </div>
      <div class="store-card-source">
        ${getSourceBadge(store.source)}
      </div>
      <div class="store-card-actions">
        <button class="btn btn-primary btn-detail" data-id="${store.id}">详情</button>
        <button class="btn btn-cancel btn-edit" data-id="${store.id}">编辑</button>
        <button class="btn btn-danger btn-delete" data-id="${store.id}">删除</button>
      </div>
    </div>
  `}).join('');
}

// 渲染地图标记
function renderMapMarkers(stores) {
  if (!map) return;

  markers.forEach(m => map.remove(m));
  markers = [];

  stores.forEach(store => {
    if (!store.lng || !store.lat) return;

    const markerColor = store.source === 'amap' ? '#0d7bf7' :
                        store.source === 'gsxt' ? '#d4380d' : '#7c3aed';

    const marker = new AMap.Marker({
      position: [store.lng, store.lat],
      title: store.name,
      label: {
        content: `<div style="background:${markerColor};color:#fff;padding:2px 6px;border-radius:4px;font-size:11px;white-space:nowrap;">${escapeHtml(store.name)}</div>`,
        direction: 'top'
      }
    });

    marker.on('click', () => {
      selectedStoreId = store.id;
      showDetail(store);
      renderStoreList(currentStores);
    });

    markers.push(marker);
    map.add(marker);
  });

  if (markers.length > 0) {
    map.setFitView(markers, false, [50, 50, 50, 50]);
  }
}

// 绑定事件
function bindEvents() {
  // 搜索（带防抖）
  let searchTimer = null;
  document.getElementById('searchBtn').addEventListener('click', doSearch);
  document.getElementById('searchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doSearch();
  });
  document.getElementById('searchInput').addEventListener('input', () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(doSearch, 300);
  });

  // 筛选下拉框
  document.getElementById('districtFilter').addEventListener('change', applyCacheFilters);
  document.getElementById('statusFilter').addEventListener('change', applyCacheFilters);
  document.getElementById('sortFilter').addEventListener('change', applyCacheFilters);

  // 新增
  document.getElementById('addStoreBtn').addEventListener('click', () => openAddModal());

  // 定位
  document.getElementById('locateBtn').addEventListener('click', doLocate);

  // 设置
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  document.getElementById('closeSettingsModal').addEventListener('click', () => {
    document.getElementById('settingsModal').style.display = 'none';
  });

  // 查询新店
  document.getElementById('newStoreSearchBtn').addEventListener('click', openNewStoreModal);
  document.getElementById('closeNewStoreModal').addEventListener('click', closeNewStoreModal);
  document.getElementById('cancelNewStoreSearch').addEventListener('click', closeNewStoreModal);
  document.getElementById('doNewStoreSearch').addEventListener('click', executeNewStoreSearch);
  document.getElementById('pickLocationBtn').addEventListener('click', startPickLocation);
  document.getElementById('tycSaveKeyBtn').addEventListener('click', saveTycKey);
  document.getElementById('tycMcpLoginBtn').addEventListener('click', tycMcpLogin);
  document.getElementById('tycTestBtn').addEventListener('click', testTycConnection);
  document.getElementById('amapSaveKeyBtn').addEventListener('click', saveAmapKey);
  document.getElementById('saveNewStoreDaysBtn').addEventListener('click', saveNewStoreDays);
  document.getElementById('clearCacheBtn').addEventListener('click', clearCacheAction);
  document.getElementById('importExcelBtn').addEventListener('click', importExcelAction);
  document.getElementById('batchGeocodeBtn').addEventListener('click', batchGeocodeAction);

  checkTycLoginStatus();

  // POI搜索
  document.getElementById('poiSearchBtn').addEventListener('click', openPoiModal);
  document.getElementById('closePoiModal').addEventListener('click', closePoiModal);
  document.getElementById('cancelPoiSearch').addEventListener('click', closePoiModal);
  document.getElementById('doPoiSearch').addEventListener('click', executePoiSearch);

  // 工商查询
  document.getElementById('gsxtSearchBtn').addEventListener('click', openGsxtModal);
  document.getElementById('closeGsxtModal').addEventListener('click', closeGsxtModal);
  document.getElementById('cancelGsxtSearch').addEventListener('click', closeGsxtModal);
  document.getElementById('doGsxtSearch').addEventListener('click', executeGsxtSearch);

  // 关闭弹窗
  document.getElementById('closeDetailModal').addEventListener('click', () => {
    document.getElementById('detailModal').style.display = 'none';
  });
  document.getElementById('closeAddModal').addEventListener('click', closeAddModal);
  document.getElementById('cancelForm').addEventListener('click', closeAddModal);

  // 表单提交
  document.getElementById('storeForm').addEventListener('submit', handleFormSubmit);

  // 店铺卡片点击事件 - 全局事件委托（统一处理所有列表点击）
  document.getElementById('storeList').addEventListener('click', globalStoreListClick);

  // POI结果点击事件
  document.getElementById('poiResults').addEventListener('click', handlePoiResultClick);

  // 点击遮罩关闭弹窗
  ['detailModal', 'addModal', 'poiModal', 'gsxtModal', 'settingsModal', 'newStoreModal'].forEach(id => {
    document.getElementById(id).addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        e.currentTarget.style.display = 'none';
      }
    });
  });
}

// 全局列表点击委托 - 统一处理所有storeList内的点击
function globalStoreListClick(e) {
  const btn = e.target.closest('button');

  if (btn) {
    e.stopPropagation();
    const id = btn.id;

    if (id === 'clearCachedListBtn') {
      showingCachedList = false;
      cachedMarkers.forEach(m => map.remove(m));
      cachedMarkers = [];
      if (cachedCluster) cachedCluster.setData([]);
      loadStores();
    } else if (id === 'filterNewBtn' || id === 'filterNewBtn2') {
      filterNewStoreClick();
    } else if (id === 'toggleMarkersBtn' || id === 'toggleMarkersBtn2') {
      toggleCachedMarkers();
    } else if (id === 'showAllCachedBtn' || id === 'cancelFilterImport' || id === 'clearSearchBtn') {
      showingCachedList = false;
      document.getElementById('searchInput').value = '';
      restoreAllMapMarkers();
      loadCachedCompanies();
    } else if (id === 'clearNearbyBtn') {
      nearbyMarkers.forEach(m => map.remove(m));
      nearbyMarkers = [];
      if (clickSearchMarker) { map.remove(clickSearchMarker); clickSearchMarker = null; }
      if (clickSearchCircle) { map.remove(clickSearchCircle); clickSearchCircle = null; }
      loadStores();
    } else if (id === 'loadMoreBtn') {
      if (window._allCachedData) {
        btn.remove();
        document.getElementById('storeList').insertAdjacentHTML('beforeend', renderCacheCards(window._allCachedData, 100, window._allCachedData.length));
      }
    } else if (id === 'doFilterBtn') {
      const m = parseInt(document.getElementById('filterMonthsInput').value) || 2;
      const area = document.getElementById('filterInputArea');
      if (area) area.remove();
      filterCachedByMonths(window._allCachedData, m);
    } else if (id === 'cancelFilterBtn') {
      const area = document.getElementById('filterInputArea');
      if (area) area.remove();
    } else if (btn.classList.contains('btn-import-nearby')) {
      const idx = parseInt(btn.dataset.nearbyIdx);
      const poi = window._nearbyPois && window._nearbyPois[idx];
      if (poi) {
        importPoiAsStoreFromRest(poi);
        btn.textContent = '已导入';
        btn.disabled = true;
        btn.classList.remove('btn-success');
        btn.classList.add('btn-cancel');
      }
    } else if (btn.classList.contains('btn-detail')) {
      const store = currentStores.find(s => s.id === btn.dataset.id);
      if (store) showDetail(store);
    } else if (btn.classList.contains('btn-edit')) {
      const store = currentStores.find(s => s.id === btn.dataset.id);
      if (store) openEditModal(store);
    } else if (btn.classList.contains('btn-delete')) {
      handleDelete(btn.dataset.id);
    }
    return;
  }

  // 卡片点击
  const card = e.target.closest('.store-card');
  if (!card) return;

  const idx = card.dataset.nearbyIdx;
  const storeId = card.dataset.id;

  if (idx !== undefined) {
    const item = window._nearbyPois && window._nearbyPois[parseInt(idx)];
    if (!item) return;
    if (item.lng && item.lat) {
      map.setZoomAndCenter(18, [item.lng, item.lat]);
    } else if (item.address) {
      geocodeAndLocate(item, parseInt(idx));
    }
  } else if (storeId) {
    const store = currentStores.find(s => s.id === storeId);
    if (store && store.lng && store.lat && map) {
      selectedStoreId = storeId;
      map.setZoomAndCenter(18, [store.lng, store.lat]);
    }
  }
}

// 即时地理编码并定位
async function geocodeAndLocate(item, idx) {
  showLocateStatus('正在定位...');
  const amapKey = getAmapKey();
  try {
    const geoData = await fetchJson(`https://restapi.amap.com/v3/geocode/geo?key=${amapKey}&address=${encodeURIComponent(item.address)}&output=json`);
    if (geoData.status === '1' && geoData.geocodes && geoData.geocodes[0]) {
      const loc = geoData.geocodes[0].location.split(',');
      item.lng = parseFloat(loc[0]);
      item.lat = parseFloat(loc[1]);
      map.setZoomAndCenter(18, [item.lng, item.lat]);
      addCachedMarker(item, idx);
      await window.api.saveCoords(item.name, item.lng, item.lat);
      showLocateStatus(`已定位：${item.name}`, 2000);
    } else {
      showLocateStatus('无法定位该地址', 2000);
    }
  } catch (e) {
    showLocateStatus('定位失败', 2000);
  }
}

// ========== POI搜索功能 ==========

function openPoiModal() {
  document.getElementById('poiModal').style.display = 'flex';
  document.getElementById('poiResults').innerHTML = '';
  // 联动：自动填入当前选中的城市
  const currentCity = document.getElementById('cityFilter').value;
  if (currentCity) {
    document.getElementById('poiCity').value = currentCity;
  }
}

function closePoiModal() {
  document.getElementById('poiModal').style.display = 'none';
}

function executePoiSearch() {
  if (!map) {
    alert('地图未加载，无法进行POI搜索');
    return;
  }

  const city = document.getElementById('poiCity').value.trim() || '北京';
  const keyword = document.getElementById('poiKeyword').value.trim() || '餐饮';

  const resultsDiv = document.getElementById('poiResults');
  resultsDiv.innerHTML = '<div class="poi-loading">正在搜索中...</div>';

  const amapKey = getAmapKey();

  window.api.searchPoi(amapKey, city, keyword).then(result => {
    if (result.status === '1' && result.pois && result.pois.length > 0) {
      const pois = result.pois;

      resultsDiv.innerHTML = `
        <p style="font-size:12px;color:#a0a0b0;margin-bottom:8px;">
          找到 ${pois.length} 个结果 <span class="source-badge badge-amap">高德地图</span>
        </p>
        ${pois.map((poi, idx) => `
          <div class="poi-item" data-idx="${idx}">
            <div class="poi-item-info">
              <div class="poi-item-name">${escapeHtml(poi.name)}</div>
              <div class="poi-item-addr">${escapeHtml(poi.address || '地址未知')}</div>
              <div class="poi-item-type">${escapeHtml(poi.type || '')}</div>
            </div>
            <button class="btn btn-success btn-import-poi" data-idx="${idx}">导入</button>
          </div>
        `).join('')}
      `;

      window._poiResults = pois;
    } else {
      resultsDiv.innerHTML = '<div class="poi-loading">未找到相关结果，试试其他关键词</div>';
    }
  }).catch(err => {
    console.error('POI搜索失败:', err);
    resultsDiv.innerHTML = '<div class="poi-loading">搜索失败，请检查网络</div>';
  });
}

// 处理POI结果点击
function handlePoiResultClick(e) {
  const btn = e.target.closest('.btn-import-poi');
  if (!btn) return;

  const idx = parseInt(btn.dataset.idx);
  const poi = window._poiResults && window._poiResults[idx];
  if (!poi) return;

  importPoiAsStoreFromRest(poi);
  btn.textContent = '已导入';
  btn.disabled = true;
  btn.classList.remove('btn-success');
  btn.classList.add('btn-cancel');
}

// 将POI数据导入为店铺（REST API格式，location是字符串"lng,lat"）
async function importPoiAsStore(poi) {
  const location = poi.location;
  let category = getCategoryFromType(poi.type);

  let lng = null, lat = null;
  if (location && typeof location === 'string') {
    const parts = location.split(',').map(Number);
    lng = parts[0];
    lat = parts[1];
  } else if (location && location.lng) {
    lng = location.lng;
    lat = location.lat;
  }

  const store = {
    name: poi.name,
    address: poi.address || '',
    lng: lng,
    lat: lat,
    category: category,
    openDate: '',
    owner: '',
    phone: poi.tel || '',
    source: 'amap',
    sourceDetail: {
      poiId: poi.id,
      type: poi.type,
      fetchTime: new Date().toISOString()
    },
    license: {
      no: '',
      name: '',
      type: '',
      regDate: '',
      scope: ''
    }
  };

  await window.api.addStore(store);
  await loadStores();
}

// ========== 工商查询功能 ==========

function openGsxtModal() {
  document.getElementById('gsxtModal').style.display = 'flex';
}

function closeGsxtModal() {
  document.getElementById('gsxtModal').style.display = 'none';
}

function executeGsxtSearch() {
  const keyword = document.getElementById('gsxtKeyword').value.trim();
  if (!keyword) {
    alert('请输入企业名称或统一社会信用代码');
    return;
  }

  // 打开国家企业信用信息公示系统的搜索页面
  const url = `https://www.gsxt.gov.cn/index.html`;
  
  // 通过 electron shell 打开外部浏览器
  if (window.api && window.api.openExternal) {
    window.api.openExternal(url);
  } else {
    // fallback: 使用 window.open（在 electron 中可能会被拦截）
    window.open(url, '_blank');
  }

  alert(`请在打开的浏览器中搜索：\n\n"${keyword}"\n\n查到信息后，可以回到本应用手动录入或编辑店铺的营业执照信息。`);
}

// ========== GPS + IP 双重定位 ==========

async function doLocate() {
  if (!map) return;

  const btn = document.getElementById('locateBtn');
  btn.classList.add('locating');
  btn.textContent = '定位中...';

  showLocateStatus('正在获取位置...');

  const amapKey = getAmapKey();

  try {
    // 优先使用Windows系统定位（精确到街道级别）
    const pos = await window.api.systemLocate();

    // 系统定位成功，获取到精确坐标
    map.setZoomAndCenter(15, [pos.lng, pos.lat]);
    addLocationMarker(pos.lng, pos.lat);

    // 逆地理编码获取详细地址
    try {
      const data = await window.api.regeo(amapKey, pos.lng, pos.lat);
      if (data.status === '1' && data.regeocode) {
        const comp = data.regeocode.addressComponent;
        const city = (comp.city || comp.province || '').replace('市', '');
        const district = comp.district || '';
        setCityAndDistrict(city, district);

        btn.classList.remove('locating');
        btn.textContent = '定位';
        showLocateStatus(`精确定位：${city}${district}`, 3000);
        return;
      }
    } catch (e) {}

    btn.classList.remove('locating');
    btn.textContent = '定位';
    showLocateStatus('定位成功', 3000);
  } catch (err) {
    // 系统定位失败，使用IP定位兜底
    console.log('系统定位失败，使用IP兜底:', err.message);
    doIpLocateFallback();
  }
}

// IP定位兜底
async function doIpLocateFallback() {
  const amapKey = getAmapKey();
  const btn = document.getElementById('locateBtn');

  try {
    const data = await window.api.ipLocate(amapKey);

    if (data.status === '1' && data.city) {
      const city = data.city.replace('市', '');
      const province = data.province || '';

      let center = null;
      if (data.rectangle) {
        const parts = data.rectangle.split(';');
        if (parts.length === 2) {
          const p1 = parts[0].split(',');
          const p2 = parts[1].split(',');
          const lng = (parseFloat(p1[0]) + parseFloat(p2[0])) / 2;
          const lat = (parseFloat(p1[1]) + parseFloat(p2[1])) / 2;
          center = [lng, lat];
        }
      }

      if (center) {
        map.setZoomAndCenter(11, center);
        addLocationMarker(center[0], center[1]);
      }

      setCityAndDistrict(city, '');

      btn.classList.remove('locating');
      btn.textContent = '定位';
      showLocateStatus(`IP定位：${province}${data.city}`, 3000);
    } else {
      handleLocateFail();
    }
  } catch (err) {
    console.error('IP定位请求失败:', err);
    handleLocateFail();
  }
}

// 从页面script标签中提取高德Key
function getAmapKey() {
  const scripts = document.querySelectorAll('script[src*="amap.com"]');
  for (const s of scripts) {
    const match = s.src.match(/key=([^&]+)/);
    if (match) return match[1];
  }
  return '';
}

// 定位失败
function handleLocateFail() {
  const btn = document.getElementById('locateBtn');
  btn.classList.remove('locating');
  btn.textContent = '定位';

  showLocateStatus('定位失败，请手动选择城市', 3000);
}

// 设置城市和区域下拉框
function setCityAndDistrict(city, district) {
  const citySelect = document.getElementById('cityFilter');
  const districtSelect = document.getElementById('districtFilter');

  // 尝试匹配城市
  let matched = false;
  for (let i = 0; i < citySelect.options.length; i++) {
    if (citySelect.options[i].value && city.includes(citySelect.options[i].value)) {
      citySelect.value = citySelect.options[i].value;
      matched = true;
      break;
    }
  }

  if (matched) {
    // 触发城市变化，加载区域列表
    handleCityChange();

    // 设置区域
    if (district) {
      setTimeout(() => {
        for (let i = 0; i < districtSelect.options.length; i++) {
          if (districtSelect.options[i].value === district) {
            districtSelect.value = district;
            break;
          }
        }
        doSearch();
      }, 100);
    }
  }
}

// 添加当前位置标记（蓝色圆点）
let locationMarker = null;
function addLocationMarker(lng, lat) {
  if (locationMarker) {
    map.remove(locationMarker);
  }
  locationMarker = new AMap.Marker({
    position: [lng, lat],
    content: '<div style="width:14px;height:14px;background:#13c2c2;border:3px solid #fff;border-radius:50%;box-shadow:0 0 6px rgba(19,194,194,0.6);"></div>',
    offset: new AMap.Pixel(-7, -7),
    zIndex: 200
  });
  map.add(locationMarker);
}

// 显示定位状态提示
function showLocateStatus(msg, duration) {
  let statusEl = document.querySelector('.locate-status');
  if (!statusEl) {
    statusEl = document.createElement('div');
    statusEl.className = 'locate-status';
    document.querySelector('.map-panel').appendChild(statusEl);
  }
  statusEl.textContent = msg;
  statusEl.style.opacity = '1';

  if (duration) {
    setTimeout(() => {
      statusEl.style.opacity = '0';
    }, duration);
  }
}

// ========== 城市/区域联动 ==========

function handleCityChange() {
  const city = document.getElementById('cityFilter').value;
  const districtSelect = document.getElementById('districtFilter');

  // 清空区域选项
  districtSelect.innerHTML = '<option value="">全部区域</option>';

  if (city && CITY_DISTRICTS[city]) {
    CITY_DISTRICTS[city].forEach(dist => {
      const opt = document.createElement('option');
      opt.value = dist;
      opt.textContent = dist;
      districtSelect.appendChild(opt);
    });
  }

  // 切换城市时更新地图中心和POI搜索城市
  if (city && map) {
    const geocoder = new AMap.Geocoder({ city: city });
    geocoder.getLocation(city, function(status, result) {
      if (status === 'complete' && result.geocodes.length > 0) {
        const loc = result.geocodes[0].location;
        map.setZoomAndCenter(11, [loc.lng, loc.lat]);
      }
    });
  }

  doSearch();
}

// ========== 原有功能 ==========

// 应用缓存筛选（区域+状态+排序）
function applyCacheFilters() {
  if (!window._allCachedData) return;

  const district = document.getElementById('districtFilter').value;
  const status = document.getElementById('statusFilter').value;
  const sort = document.getElementById('sortFilter').value;

  let filtered = window._allCachedData;

  if (district) {
    filtered = filtered.filter(item => item.district === district || (item.address && item.address.includes(district)));
  }
  if (status) {
    filtered = filtered.filter(item => item.status && item.status.includes(status));
  }

  if (sort === 'name') {
    filtered = [...filtered].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'zh'));
  } else {
    filtered = [...filtered].sort((a, b) => {
      const da = a.regDate ? new Date(a.regDate).getTime() : 0;
      const db = b.regDate ? new Date(b.regDate).getTime() : 0;
      return db - da;
    });
  }

  const newStoreDays = 30;
  const threshold = Date.now() - newStoreDays * 24 * 3600 * 1000;
  filtered.forEach(item => {
    if (item.regDate) item._isNew = new Date(item.regDate).getTime() > threshold;
  });

  window._nearbyPois = filtered;
  const container = document.getElementById('storeList');
  const newCount = filtered.filter(i => i._isNew).length;

  container.innerHTML = `
    <div class="list-header">
      <div class="list-header-title">
        <span style="font-size:13px;color:var(--text-secondary);">筛选结果 (${filtered.length}家，${newCount}家新店)</span>
      </div>
    </div>
    ${renderCacheCards(filtered, 0, Math.min(filtered.length, 100))}
  `;

  if (filtered.length > 100) {
    const btn = document.createElement('div');
    btn.id = 'loadMoreBtn';
    btn.style.cssText = 'text-align:center;padding:12px;color:var(--text-secondary);cursor:pointer;font-size:13px;';
    btn.textContent = `加载更多（${filtered.length - 100}条）`;
    container.appendChild(btn);
  }

  updateMapMarkersForFilter(filtered);
  showingCachedList = true;
}

// 填充区域下拉框选项（从缓存数据中提取）
function populateDistrictFilter() {
  if (!window._allCachedData) return;
  const districts = new Set();
  window._allCachedData.forEach(item => {
    if (item.district) districts.add(item.district);
  });
  const select = document.getElementById('districtFilter');
  select.innerHTML = '<option value="">全部区域</option>';
  [...districts].sort().forEach(d => {
    select.innerHTML += `<option value="${d}">${d}</option>`;
  });
}

function doSearch() {
  const keyword = document.getElementById('searchInput').value.trim().toLowerCase();

  // 如果正在显示缓存列表，搜索缓存数据
  if (showingCachedList && window._allCachedData) {
    if (!keyword) {
      // 空搜索恢复完整列表
      showingCachedList = false;
      loadCachedCompanies();
      return;
    }
    const filtered = window._allCachedData.filter(item =>
      (item.name && item.name.toLowerCase().includes(keyword)) ||
      (item.address && item.address.toLowerCase().includes(keyword)) ||
      (item.legalPerson && item.legalPerson.toLowerCase().includes(keyword))
    );
    renderFilteredCacheList(filtered, keyword);
    return;
  }

  // 正常搜索本地store
  loadStores({ keyword });
}

// 渲染搜索过滤后的缓存列表
function renderFilteredCacheList(items, keyword) {
  const newStoreDays = 30;
  const threshold = Date.now() - newStoreDays * 24 * 3600 * 1000;
  items.forEach(item => {
    if (item.regDate) item._isNew = new Date(item.regDate).getTime() > threshold;
  });

  window._nearbyPois = items;
  const container = document.getElementById('storeList');
  const newCount = items.filter(i => i._isNew).length;

  container.innerHTML = `
    <div style="padding:10px 12px;border-bottom:1px solid var(--border-color);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
        <span style="font-size:13px;color:#1890ff;font-weight:600;">搜索"${escapeHtml(keyword)}" (${items.length}条结果)</span>
        <button class="btn btn-cancel" id="clearSearchBtn" style="padding:3px 8px;font-size:11px;">清除搜索</button>
      </div>
    </div>
    ${items.map((item, idx) => {
      const regDateStr = item.regDate
        ? (item._isNew ? `<span style="color:#52c41a;font-weight:600;">成立：${item.regDate} (新店!)</span>` : `<span>成立：${item.regDate}</span>`)
        : '';
      return `
      <div class="store-card ${item._isNew ? 'new-store' : ''}" data-nearby-idx="${idx}">
        <div class="store-card-header">
          <span class="store-card-name">${item._isNew ? '🆕 ' : ''}${escapeHtml(item.name || '')}</span>
          <span class="store-card-badge" style="background:${item._isNew ? '#52c41a' : '#888'};">餐饮</span>
        </div>
        <div class="store-card-info">
          <span class="reg-date-cell">${regDateStr}</span>
          <span class="addr-cell">${item.address ? '地址：' + escapeHtml(item.address) : ''}</span>
          ${item.legalPerson ? `<span>法人：${escapeHtml(item.legalPerson)}</span>` : ''}
        </div>
      </div>
    `}).join('')}
  `;

  // 事件由全局委托处理
}

function handleStoreListClick(e) {
  const btn = e.target.closest('button');
  if (!btn) {
    const card = e.target.closest('.store-card');
    if (card) {
      const id = card.dataset.id;
      const store = currentStores.find(s => s.id === id);
      if (store && store.lng && store.lat && map) {
        selectedStoreId = id;
        map.setZoomAndCenter(15, [store.lng, store.lat]);
        renderStoreList(currentStores);
      }
    }
    return;
  }

  const id = btn.dataset.id;
  const store = currentStores.find(s => s.id === id);

  if (btn.classList.contains('btn-detail')) {
    showDetail(store);
  } else if (btn.classList.contains('btn-edit')) {
    openEditModal(store);
  } else if (btn.classList.contains('btn-delete')) {
    handleDelete(id);
  }
}

function showDetail(store) {
  if (!store) return;

  const license = store.license || {};
  const sourceBadge = getSourceBadge(store.source);
  
  const content = `
    <div class="detail-header">
      <h2>${escapeHtml(store.name)}</h2>
      <span class="badge">${escapeHtml(store.category)}</span>
      ${sourceBadge}
    </div>

    <div class="detail-section">
      <h3>基本信息</h3>
      <div class="detail-row">
        <span class="detail-label">详细地址</span>
        <span class="detail-value">${escapeHtml(store.address)}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">开业日期</span>
        <span class="detail-value">${store.openDate || '未知'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">负责人</span>
        <span class="detail-value">${escapeHtml(store.owner || '未填写')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">联系电话</span>
        <span class="detail-value">${escapeHtml(store.phone || '未填写')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">坐标</span>
        <span class="detail-value">${store.lng || '-'}, ${store.lat || '-'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">数据来源</span>
        <span class="detail-value">${getSourceDescription(store)}</span>
      </div>
    </div>

    <div class="detail-section">
      <h3>营业执照信息</h3>
      ${license.no ? '' : '<p style="color:var(--text-secondary);font-size:13px;margin-bottom:8px;">营业执照信息尚未录入，可点击"工商查询"在国家企业信用信息公示系统查询后录入。</p>'}
      <div class="detail-row">
        <span class="detail-label">统一社会信用代码</span>
        <span class="detail-value">${escapeHtml(license.no || '未录入')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">企业名称</span>
        <span class="detail-value">${escapeHtml(license.name || '未录入')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">企业类型</span>
        <span class="detail-value">${escapeHtml(license.type || '未录入')}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">注册日期</span>
        <span class="detail-value">${license.regDate || '未录入'}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">经营范围</span>
        <span class="detail-value">${escapeHtml(license.scope || '未录入')}</span>
      </div>
    </div>
  `;

  document.getElementById('detailContent').innerHTML = content;
  document.getElementById('detailModal').style.display = 'flex';

  if (store.lng && store.lat && map) {
    map.setZoomAndCenter(15, [store.lng, store.lat]);
  }
}

// 获取来源描述
function getSourceDescription(store) {
  switch (store.source) {
    case 'amap':
      const detail = store.sourceDetail || {};
      return `高德地图POI搜索（${detail.fetchTime ? '获取于 ' + new Date(detail.fetchTime).toLocaleDateString() : ''}）`;
    case 'gsxt':
      return '国家企业信用信息公示系统';
    case 'manual':
    default:
      return '手动录入';
  }
}

function openAddModal() {
  document.getElementById('formTitle').textContent = '新增店铺';
  document.getElementById('storeForm').reset();
  document.getElementById('storeId').value = '';
  document.getElementById('addModal').style.display = 'flex';
}

function openEditModal(store) {
  if (!store) return;

  document.getElementById('formTitle').textContent = '编辑店铺';
  document.getElementById('storeId').value = store.id;
  document.getElementById('storeName').value = store.name;
  document.getElementById('storeAddress').value = store.address;
  document.getElementById('storeLng').value = store.lng || '';
  document.getElementById('storeLat').value = store.lat || '';
  document.getElementById('storeCategory').value = store.category;
  document.getElementById('storeOpenDate').value = store.openDate;
  document.getElementById('storeOwner').value = store.owner || '';
  document.getElementById('storePhone').value = store.phone || '';

  const license = store.license || {};
  document.getElementById('licenseNo').value = license.no || '';
  document.getElementById('licenseName').value = license.name || '';
  document.getElementById('licenseType').value = license.type || '';
  document.getElementById('licenseDate').value = license.regDate || '';
  document.getElementById('licenseScope').value = license.scope || '';

  document.getElementById('addModal').style.display = 'flex';
}

function closeAddModal() {
  document.getElementById('addModal').style.display = 'none';
  document.getElementById('storeForm').reset();
}

async function handleFormSubmit(e) {
  e.preventDefault();

  const store = {
    name: document.getElementById('storeName').value.trim(),
    address: document.getElementById('storeAddress').value.trim(),
    lng: parseFloat(document.getElementById('storeLng').value) || null,
    lat: parseFloat(document.getElementById('storeLat').value) || null,
    category: document.getElementById('storeCategory').value,
    openDate: document.getElementById('storeOpenDate').value,
    owner: document.getElementById('storeOwner').value.trim(),
    phone: document.getElementById('storePhone').value.trim(),
    source: 'manual',
    license: {
      no: document.getElementById('licenseNo').value.trim(),
      name: document.getElementById('licenseName').value.trim(),
      type: document.getElementById('licenseType').value.trim(),
      regDate: document.getElementById('licenseDate').value,
      scope: document.getElementById('licenseScope').value.trim()
    }
  };

  const id = document.getElementById('storeId').value;

  if (id) {
    store.id = id;
    await window.api.updateStore(store);
  } else {
    await window.api.addStore(store);
  }

  closeAddModal();
  await loadStores();
}

async function handleDelete(id) {
  if (!confirm('确定要删除这个店铺吗？')) return;
  await window.api.deleteStore(id);
  await loadStores();
}

// ========== 查询新店功能 ==========

let pickingLocation = false;
let pickedLocation = null;

function openNewStoreModal() {
  document.getElementById('newStoreModal').style.display = 'flex';
  document.getElementById('newStoreLocation').value = '';
  pickedLocation = null;
}

function closeNewStoreModal() {
  document.getElementById('newStoreModal').style.display = 'none';
  pickingLocation = false;
}

function startPickLocation() {
  pickingLocation = true;
  closeNewStoreModal();
  showLocateStatus('请在地图上点击选择位置...', 10000);
}

// 修改地图点击：如果正在选择位置模式，则只选点不搜索
async function handleMapClickWrapper(e) {
  if (pickingLocation) {
    const lng = e.lnglat.getLng();
    const lat = e.lnglat.getLat();
    pickingLocation = false;

    // 显示标记
    if (clickSearchMarker) map.remove(clickSearchMarker);
    clickSearchMarker = new AMap.Marker({
      position: [lng, lat],
      content: '<div style="width:18px;height:18px;background:#52c41a;border:3px solid #fff;border-radius:50%;box-shadow:0 0 8px rgba(82,196,26,0.6);"></div>',
      offset: new AMap.Pixel(-9, -9),
      zIndex: 150
    });
    map.add(clickSearchMarker);

    // 逆地理编码获取地址
    const amapKey = getAmapKey();
    try {
      const geoData = await window.api.regeo(amapKey, lng, lat);
      if (geoData.status === '1' && geoData.regeocode) {
        const comp = geoData.regeocode.addressComponent;
        const city = comp.city || comp.province || '';
        const district = comp.district || '';
        const township = comp.township || '';
        const location = city + district + township;

        pickedLocation = { lng, lat, region: location, adcode: comp.adcode || '' };
        document.getElementById('newStoreLocation').value = location;
        showLocateStatus(`已选择：${location}`, 2000);
      }
    } catch (err) {}

    // 重新打开弹窗
    document.getElementById('newStoreModal').style.display = 'flex';
  }
  // 不再自动搜索
}

async function executeNewStoreSearch() {
  const locationInput = document.getElementById('newStoreLocation').value.trim();
  const months = parseInt(document.getElementById('newStoreMonths').value) || 2;

  if (!locationInput) {
    alert('请输入或选择搜索地点');
    return;
  }

  closeNewStoreModal();

  const tycStatus = await window.api.tycCheckLogin();
  if (!tycStatus.loggedIn) {
    showLocateStatus('请先在设置中配置天眼查 API Key', 3000);
    return;
  }

  showLocateStatus(`正在搜索 ${locationInput} ${months}个月内新注册的餐饮企业...`);

  // 清除旧标记
  nearbyMarkers.forEach(m => map.remove(m));
  nearbyMarkers = [];

  try {
    // 搜索10页 = 最多200条，然后按时间筛选
    const adcode = pickedLocation ? pickedLocation.adcode : '';
    const allResults = await window.api.tycSearchRegion(locationInput, 10, adcode);

    if (!allResults || allResults.length === 0) {
      showLocateStatus('该区域未找到餐饮企业', 3000);
      return;
    }

    showLocateStatus(`已搜索到 ${allResults.length} 家，正在筛选 ${months} 个月内注册的...`);

    // 按时间筛选：只保留 N 个月内注册的
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - months);
    const cutoffTime = cutoffDate.getTime();

    const filtered = allResults.filter(item => {
      if (!item.regDate) return false;
      return new Date(item.regDate).getTime() > cutoffTime;
    });

    // 按成立日期降序
    filtered.sort((a, b) => {
      return new Date(b.regDate).getTime() - new Date(a.regDate).getTime();
    });

    // 全部标为新店
    filtered.forEach(item => { item._isNew = true; });

    if (filtered.length === 0) {
      showLocateStatus(`${locationInput} 在 ${months} 个月内没有新注册的餐饮企业（共搜索 ${allResults.length} 家）`, 5000);
      return;
    }

    showLocateStatus(`找到 ${filtered.length} 家 ${months}个月内新注册的餐饮企业（共搜索 ${allResults.length} 家）！正在获取地址...`);

    // 渲染列表
    renderTycResults(filtered, `${locationInput}（${months}个月内新店）`);

    // 获取地址并标记
    const lng = pickedLocation ? pickedLocation.lng : null;
    const lat = pickedLocation ? pickedLocation.lat : null;
    fetchAddressesAndMark(filtered, lng, lat);

  } catch (err) {
    console.error('新店搜索失败:', err);
    showLocateStatus('搜索失败: ' + (err.message || ''), 3000);
  }
}

// ========== 设置页面 ==========

async function openSettings() {
  document.getElementById('settingsModal').style.display = 'flex';

  // 加载当前配置
  const config = await window.api.getConfig();
  document.getElementById('tycApiKeyInput').value = config.tianyancha_api_key || '';
  document.getElementById('amapKeyInput').value = config.amap_key || '';
  document.getElementById('newStoreDays').value = config.new_store_days || 30;

  // 更新状态
  updateTycStatusDisplay();
  updateCacheStats();
}

async function updateCacheStats() {
  const stats = await window.api.cacheStats();
  const all = await window.api.cacheGetAll();
  const withCoords = all.filter(i => i.lng && i.lat).length;
  const needGeo = all.filter(i => i.address && !i.lng).length;
  document.getElementById('cacheStatsText').textContent = `${stats.total} 家（${withCoords} 有坐标，${needGeo} 待编码）`;
}

async function clearCacheAction() {
  if (!confirm('确定清空所有缓存？下次查询将重新从天眼查获取。')) return;
  await window.api.cacheClear();
  updateCacheStats();
  showLocateStatus('缓存已清空', 2000);
}

async function importExcelAction() {
  const result = await window.api.importExcel();
  if (result.success) {
    updateCacheStats();
    showingCachedList = false;
    loadCachedCompanies();
    showImportResultToast(result);
  } else if (result.error !== '取消选择') {
    alert('导入失败：' + result.error);
  }
}

// 显示导入结果悬浮窗
function showImportResultToast(result) {
  const old = document.getElementById('importToast');
  if (old) old.remove();

  const toast = document.createElement('div');
  toast.id = 'importToast';
  toast.style.cssText = 'position:fixed;top:60px;right:20px;background:var(--bg-panel);border:1px solid #52c41a;border-radius:10px;padding:16px 20px;z-index:2000;min-width:280px;box-shadow:0 4px 20px rgba(0,0,0,0.4);';
  toast.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
      <span style="font-size:14px;font-weight:600;color:#52c41a;">导入完成</span>
      <span id="closeImportToast" style="cursor:pointer;color:var(--text-secondary);font-size:18px;">&times;</span>
    </div>
    <div style="font-size:13px;color:var(--text-primary);line-height:1.8;">
      <div>文件：${escapeHtml(result.file)}</div>
      <div>处理：${result.count} 条</div>
      <div style="color:#52c41a;font-weight:600;">新增：${result.newlyAdded} 家</div>
      <div style="color:var(--text-secondary);">重复：${result.count - result.newlyAdded} 条</div>
    </div>
    ${result.newlyAdded > 0 ? `<button id="filterNewImportsBtn" class="btn btn-success" style="width:100%;margin-top:10px;padding:6px;">筛选本次新增 (${result.newlyAdded}家)</button>` : ''}
  `;

  document.body.appendChild(toast);
  document.getElementById('closeImportToast').addEventListener('click', () => toast.remove());

  if (result.newlyAdded > 0 && result.newNames) {
    document.getElementById('filterNewImportsBtn').addEventListener('click', () => {
      toast.remove();
      filterByNames(result.newNames);
    });
  }

  setTimeout(() => { if (toast.parentNode) toast.remove(); }, 15000);
}

// 按企业名称列表筛选显示
function filterByNames(names) {
  if (!window._allCachedData) return;
  const nameSet = new Set(names);
  const filtered = window._allCachedData.filter(item => nameSet.has(item.name));
  filtered.sort((a, b) => {
    const da = a.regDate ? new Date(a.regDate).getTime() : 0;
    const db = b.regDate ? new Date(b.regDate).getTime() : 0;
    return db - da;
  });
  filtered.forEach(item => { item._isNew = true; });

  window._nearbyPois = filtered;
  const container = document.getElementById('storeList');

  container.innerHTML = `
    <div style="padding:10px 12px;border-bottom:1px solid var(--border-color);">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:13px;color:#52c41a;font-weight:600;">本次新增 (${filtered.length}家)</span>
        <button class="btn btn-danger" id="cancelFilterImport" style="padding:3px 8px;font-size:11px;">取消筛选</button>
      </div>
    </div>
    ${filtered.map((item, idx) => `
      <div class="store-card new-store" data-nearby-idx="${idx}">
        <div class="store-card-header">
          <span class="store-card-name">🆕 ${escapeHtml(item.name || '')}</span>
          <span class="store-card-badge" style="background:#52c41a;">新增</span>
        </div>
        <div class="store-card-info">
          <span style="color:#52c41a;font-weight:600;">成立：${item.regDate || '未知'}</span>
          <span class="addr-cell">${item.address ? '地址：' + escapeHtml(item.address) : ''}</span>
          ${item.legalPerson ? `<span>法人：${escapeHtml(item.legalPerson)}</span>` : ''}
        </div>
      </div>
    `).join('')}
  `;

  // 事件由全局委托处理
}

let geocodingActive = false;

async function batchGeocodeAction() {
  if (geocodingActive) {
    geocodingActive = false; // 停止
    document.getElementById('batchGeocodeBtn').textContent = '批量地理编码（获取坐标）';
    return;
  }

  const cached = await window.api.cacheGetAll();
  const needGeocode = cached.filter(i => i.address && i.name && !i.lng);

  if (needGeocode.length === 0) {
    alert('所有有地址的企业已有坐标，无需编码。');
    return;
  }

  if (!confirm(`共 ${needGeocode.length} 条需要地理编码。\n\n将在后台运行（约 ${Math.ceil(needGeocode.length / 30)} 分钟），期间可正常使用软件。\n\n点击"确定"开始，再次点击按钮可停止。`)) {
    return;
  }

  geocodingActive = true;
  const btn = document.getElementById('batchGeocodeBtn');
  btn.textContent = '停止编码';
  btn.style.background = '#ff4d4f';
  const progressEl = document.getElementById('geocodeProgress');

  const amapKey = getAmapKey();
  let done = 0;
  let success = 0;

  for (let i = 0; i < needGeocode.length; i++) {
    if (!geocodingActive) break;

    const item = needGeocode[i];
    try {
      const geoData = await fetchJson(`https://restapi.amap.com/v3/geocode/geo?key=${amapKey}&address=${encodeURIComponent(item.address)}&output=json`);
      if (geoData.status === '1' && geoData.geocodes && geoData.geocodes[0]) {
        const loc = geoData.geocodes[0].location.split(',');
        await window.api.saveCoords(item.name, parseFloat(loc[0]), parseFloat(loc[1]));
        success++;
      }
    } catch (e) {}

    done++;
    if (done % 5 === 0) {
      progressEl.textContent = `进度：${done}/${needGeocode.length}（成功 ${success}）`;
      progressEl.style.color = '#13c2c2';
    }

    // 高德免费API限制：约30次/秒，留余量
    await new Promise(r => setTimeout(r, 200));
  }

  geocodingActive = false;
  btn.textContent = '批量地理编码（获取坐标）';
  btn.style.background = '';
  progressEl.textContent = `完成！${success}/${done} 条成功编码。重启应用后生效。`;
  progressEl.style.color = '#52c41a';
  updateCacheStats();
}

async function updateTycStatusDisplay() {
  const status = await window.api.tycCheckLogin();
  const dot = document.getElementById('tycStatusDot');
  const text = document.getElementById('tycStatusText');
  if (status.loggedIn) {
    dot.classList.add('connected');
    text.textContent = '已连接';
    text.style.color = '#52c41a';
  } else {
    dot.classList.remove('connected');
    text.textContent = '未连接';
    text.style.color = '#ff4d4f';
  }
}

async function saveTycKey() {
  const key = document.getElementById('tycApiKeyInput').value.trim();
  if (!key) {
    alert('请输入 API Key');
    return;
  }
  await window.api.tycSetKey(key);
  updateTycStatusDisplay();
  showLocateStatus('天眼查 API Key 已保存', 2000);
}

async function tycMcpLogin() {
  const btn = document.getElementById('tycMcpLoginBtn');
  btn.textContent = '登录中...';
  btn.disabled = true;

  const result = await window.api.tycMcpLogin();

  if (result.success) {
    document.getElementById('tycApiKeyInput').value = result.token || '';
    updateTycStatusDisplay();
    showLocateStatus('天眼查登录成功！', 3000);
  } else {
    alert('登录未完成: ' + (result.error || ''));
  }

  btn.textContent = 'MCP 登录天眼查';
  btn.disabled = false;
}

async function testTycConnection() {
  const btn = document.getElementById('tycTestBtn');
  btn.textContent = '测试中...';
  btn.disabled = true;

  const result = await window.api.tycTestConnection();

  if (result.success) {
    alert('连接成功！天眼查 MCP 接口可用。');
    updateTycStatusDisplay();
  } else {
    alert('连接失败: ' + (result.error || '请检查 API Key'));
  }

  btn.textContent = '测试连接';
  btn.disabled = false;
}

async function saveAmapKey() {
  const key = document.getElementById('amapKeyInput').value.trim();
  if (!key) {
    alert('请输入高德地图 API Key');
    return;
  }
  await window.api.saveConfig('amap_key', key);
  alert('高德地图 API Key 已保存，重启应用后生效。');
}

async function saveNewStoreDays() {
  const days = parseInt(document.getElementById('newStoreDays').value) || 30;
  await window.api.saveConfig('new_store_days', days);
  showLocateStatus(`新店判定已更新：${days}天内注册视为新店`, 2000);
}

// 获取新店判定天数
async function getNewStoreDays() {
  const config = await window.api.getConfig();
  return config.new_store_days || 30;
}

async function checkTycLoginStatus() {
  const result = await window.api.tycCheckLogin();
  const btn = document.getElementById('settingsBtn');
  if (result.loggedIn) {
    btn.style.background = '#52c41a';
    btn.title = '设置（天眼查已连接）';
  }
}

// XSS防护
function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
