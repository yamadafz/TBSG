/**
 * 企业信息缓存模块
 * 将天眼查查询过的企业信息缓存到本地文件，避免重复查询
 */

const fs = require('fs');
const path = require('path');

const CACHE_FILE = path.join(__dirname, 'company-cache.json');
const REGION_CACHE_FILE = path.join(__dirname, 'region-cache.json');

let cache = null;
let regionCache = null;
let savePending = false;
let saveTimer = null;

function loadCache() {
  if (cache !== null) return cache;
  try {
    if (fs.existsSync(CACHE_FILE)) {
      cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf-8'));
    } else {
      cache = {};
    }
  } catch (e) {
    cache = {};
  }
  return cache;
}

// 防抖保存：多次setCache后只写一次文件
function saveCache() {
  savePending = true;
  if (saveTimer) return; // 已有定时器等待中
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (savePending) {
      savePending = false;
      try {
        fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf-8');
      } catch (e) {
        console.error('保存缓存失败:', e.message);
      }
    }
  }, 2000); // 2秒防抖
}

// 立即强制保存（应用退出时调用）
function flushCache() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (cache) {
    try {
      fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf-8');
    } catch (e) {}
  }
}

// 获取缓存的企业信息
function getCached(companyName) {
  loadCache();
  return cache[companyName] || null;
}

// 缓存企业信息
function setCache(companyName, data) {
  loadCache();
  cache[companyName] = {
    ...data,
    _cachedAt: new Date().toISOString()
  };
  saveCache();
}

// 批量获取缓存
function getCachedBatch(names) {
  loadCache();
  const result = {};
  for (const name of names) {
    if (cache[name]) {
      result[name] = cache[name];
    }
  }
  return result;
}

// 获取缓存统计
function getCacheStats() {
  loadCache();
  return {
    total: Object.keys(cache).length,
    size: CACHE_FILE && fs.existsSync(CACHE_FILE) ? fs.statSync(CACHE_FILE).size : 0
  };
}

// 清空缓存
function clearCache() {
  cache = {};
  regionCache = {};
  saveCache();
  saveRegionCache();
}

// 获取所有缓存数据
function getCacheAll() {
  loadCache();
  return Object.values(cache);
}

// ===== 区域搜索结果缓存 =====

function loadRegionCache() {
  if (regionCache !== null) return regionCache;
  try {
    if (fs.existsSync(REGION_CACHE_FILE)) {
      regionCache = JSON.parse(fs.readFileSync(REGION_CACHE_FILE, 'utf-8'));
    } else {
      regionCache = {};
    }
  } catch (e) {
    regionCache = {};
  }
  return regionCache;
}

function saveRegionCache() {
  try {
    fs.writeFileSync(REGION_CACHE_FILE, JSON.stringify(regionCache), 'utf-8');
  } catch (e) {}
}

// 获取区域搜索缓存（key = adcode 或 region关键词）
function getRegionCached(key) {
  loadRegionCache();
  return regionCache[key] || null;
}

// 保存区域搜索结果
function setRegionCache(key, results) {
  loadRegionCache();
  regionCache[key] = {
    results: results,
    _cachedAt: new Date().toISOString()
  };
  saveRegionCache();
}

module.exports = { getCached, setCache, getCachedBatch, getCacheStats, clearCache, getCacheAll, getRegionCached, setRegionCache, flushCache };
