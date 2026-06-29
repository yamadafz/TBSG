const { app, BrowserWindow, ipcMain, shell, session, dialog } = require('electron');
const path = require('path');
const https = require('https');
const http = require('http');
const fs = require('fs');
const { execFile } = require('child_process');
const { URL } = require('url');

let mainWindow;
let localServer;
const LOCAL_PORT = 18234;

// 开启硬件加速
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blacklist');

// 启动本地HTTP服务器（使高德浏览器定位能正常工作）
function startLocalServer() {
  return new Promise((resolve) => {
    const mimeTypes = {
      '.html': 'text/html; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.svg': 'image/svg+xml'
    };

    localServer = http.createServer((req, res) => {
      let filePath = path.join(__dirname, req.url === '/' ? 'index.html' : req.url);
      const ext = path.extname(filePath);
      const contentType = mimeTypes[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, content) => {
        if (err) {
          res.writeHead(404);
          res.end('Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': contentType });
          res.end(content);
        }
      });
    });

    localServer.listen(LOCAL_PORT, '127.0.0.1', () => {
      console.log(`本地服务器启动: http://127.0.0.1:${LOCAL_PORT}`);
      resolve();
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: '餐饮新开店铺信息查询工具',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  // 允许地理定位权限（自动同意）
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'geolocation') {
      callback(true);
    } else {
      callback(true); // 允许所有权限请求
    }
  });

  // 隐藏菜单栏
  mainWindow.setMenuBarVisibility(false);
  mainWindow.setAutoHideMenuBar(true);

  // 通过HTTP加载页面（使高德地图定位生效）
  mainWindow.loadURL(`http://127.0.0.1:${LOCAL_PORT}/index.html`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  await startLocalServer();
  createWindow();

  // 自动加载天眼查 API Key
  try {
    const configPath = path.join(__dirname, 'config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      if (config.tianyancha_api_key) {
        tycClient.setApiKey(config.tianyancha_api_key);
        console.log('天眼查 API Key 已加载');
      }
    }
  } catch (e) {
    console.error('加载配置失败:', e.message);
  }
});

app.on('window-all-closed', () => {
  if (localServer) localServer.close();
  // 确保缓存写入文件
  companyCache.flushCache();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// IPC handlers for data operations
ipcMain.handle('get-stores', (event, filters) => {
  const { getStores } = require('./data/store-manager');
  return getStores(filters);
});

ipcMain.handle('add-store', (event, store) => {
  const { addStore } = require('./data/store-manager');
  return addStore(store);
});

ipcMain.handle('delete-store', (event, id) => {
  const { deleteStore } = require('./data/store-manager');
  return deleteStore(id);
});

ipcMain.handle('update-store', (event, store) => {
  const { updateStore } = require('./data/store-manager');
  return updateStore(store);
});

ipcMain.handle('open-external', (event, url) => {
  return shell.openExternal(url);
});

// IP定位接口（通过主进程发起HTTP请求）
ipcMain.handle('ip-locate', (event, amapKey) => {
  return new Promise((resolve, reject) => {
    const url = `https://restapi.amap.com/v3/ip?key=${amapKey}&output=json`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
});

// 逆地理编码接口
ipcMain.handle('regeo', (event, amapKey, lng, lat) => {
  return new Promise((resolve, reject) => {
    const url = `https://restapi.amap.com/v3/geocode/regeo?key=${amapKey}&location=${lng},${lat}&output=json`;
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
});

// Windows系统精确定位（通过PowerShell调用System.Device.Location）
ipcMain.handle('system-locate', () => {
  return new Promise((resolve, reject) => {
    const scriptPath = app.isPackaged
      ? path.join(process.resourcesPath, 'scripts', 'get-location.ps1')
      : path.join(__dirname, 'scripts', 'get-location.ps1');
    execFile('powershell', ['-ExecutionPolicy', 'Bypass', '-File', scriptPath], { timeout: 15000 }, (err, stdout) => {
      if (err) {
        reject(err);
        return;
      }
      const result = stdout.trim();
      if (result === 'FAIL' || !result.includes(',')) {
        reject(new Error('系统定位失败'));
        return;
      }
      const [lat, lng] = result.split(',').map(Number);
      if (isNaN(lat) || isNaN(lng)) {
        reject(new Error('坐标解析失败'));
        return;
      }
      resolve({ lat, lng });
    });
  });
});

// 搜索附近POI（通过REST API，多页加载）
ipcMain.handle('search-nearby', (event, amapKey, lng, lat, radius, keyword, maxPages) => {
  const pages = maxPages || 4; // 默认4页，每页25条=最多100条
  const types = '050000'; // 餐饮服务大类代码
  const kw = keyword ? `&keywords=${encodeURIComponent(keyword)}` : '';

  const fetchPage = (page) => {
    return new Promise((resolve, reject) => {
      const url = `https://restapi.amap.com/v3/place/around?key=${amapKey}&location=${lng},${lat}&radius=${radius}&types=${types}&offset=25&page=${page}&extensions=all&output=json${kw}`;
      https.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); }
          catch (e) { reject(e); }
        });
      }).on('error', reject);
    });
  };

  return (async () => {
    let allPois = [];
    for (let p = 1; p <= pages; p++) {
      const result = await fetchPage(p);
      if (result.status === '1' && result.pois && result.pois.length > 0) {
        allPois = allPois.concat(result.pois);
        if (result.pois.length < 25) break; // 不够一页说明没有更多
      } else {
        break;
      }
    }
    return { status: '1', pois: allPois, count: allPois.length };
  })();
});

// POI关键词搜索（通过REST API，多页加载）
ipcMain.handle('search-poi', (event, amapKey, city, keyword, maxPages) => {
  const pages = maxPages || 4;
  const types = '050000';

  const fetchPage = (page) => {
    return new Promise((resolve, reject) => {
      const url = `https://restapi.amap.com/v3/place/text?key=${amapKey}&city=${encodeURIComponent(city)}&citylimit=true&types=${types}&keywords=${encodeURIComponent(keyword)}&offset=25&page=${page}&extensions=all&output=json`;
      https.get(url, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try { resolve(JSON.parse(data)); }
          catch (e) { reject(e); }
        });
      }).on('error', reject);
    });
  };

  return (async () => {
    let allPois = [];
    for (let p = 1; p <= pages; p++) {
      const result = await fetchPage(p);
      if (result.status === '1' && result.pois && result.pois.length > 0) {
        allPois = allPois.concat(result.pois);
        if (result.pois.length < 25) break;
      } else {
        break;
      }
    }
    return { status: '1', pois: allPois, count: allPois.length };
  })();
});

// 企业工商信息查询（通过天眼查MCP接口）
const { TianYanChaClient } = require('./data/tianyancha');
const companyCache = require('./data/cache');
const tycClient = new TianYanChaClient();

// 设置天眼查 API Key
ipcMain.handle('tyc-set-key', (event, key) => {
  tycClient.setApiKey(key);
  // 保存到config
  saveConfig('tianyancha_api_key', key);
  return { success: true };
});

// 检查天眼查是否已配置
ipcMain.handle('tyc-check-login', () => {
  return { loggedIn: tycClient.isReady() };
});

// 测试天眼查连接
ipcMain.handle('tyc-test-connection', async () => {
  try {
    await tycClient.init();
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
});

// 获取当前配置
ipcMain.handle('get-config', () => {
  try {
    const configPath = path.join(__dirname, 'config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (e) {}
  return {};
});

// 保存单项配置
ipcMain.handle('save-config', (event, key, value) => {
  saveConfig(key, value);
  return { success: true };
});

function saveConfig(key, value) {
  const configPath = path.join(__dirname, 'config.json');
  let config = {};
  try {
    if (fs.existsSync(configPath)) {
      config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (e) {}
  config[key] = value;
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
}

// MCP OAuth 登录流程（打开天眼查MCP web界面让用户登录）
ipcMain.handle('tyc-mcp-login', async () => {
  return new Promise((resolve) => {
    // 打开天眼查MCP登录页面
    const loginWin = new BrowserWindow({
      width: 800,
      height: 600,
      title: '天眼查 MCP 登录',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true
      }
    });

    loginWin.loadURL('https://mcp.tianyancha.com/mcp');

    // 监听URL变化，捕获token回调
    loginWin.webContents.on('did-navigate', (event, url) => {
      checkForToken(url);
    });

    loginWin.webContents.on('did-navigate-in-page', (event, url) => {
      checkForToken(url);
    });

    // 定期检查页面中是否有token信息
    const checkInterval = setInterval(async () => {
      try {
        const token = await loginWin.webContents.executeJavaScript(`
          (function() {
            // 尝试从localStorage获取token
            var token = localStorage.getItem('auth_token') || localStorage.getItem('token') || localStorage.getItem('access_token');
            if (token) return token;
            // 尝试从cookie获取
            var cookies = document.cookie;
            var match = cookies.match(/(?:auth_token|token|access_token)=([^;]+)/);
            if (match) return match[1];
            return null;
          })();
        `);

        if (token) {
          clearInterval(checkInterval);
          tycClient.setApiKey(token);
          saveConfig('tianyancha_api_key', token);
          loginWin.close();
          resolve({ success: true, token });
        }
      } catch (e) {}
    }, 2000);

    loginWin.on('closed', () => {
      clearInterval(checkInterval);
      resolve({ success: false, error: '窗口已关闭' });
    });

    function checkForToken(url) {
      // 检查URL中是否包含token参数
      try {
        const u = new URL(url);
        const token = u.searchParams.get('token') || u.searchParams.get('access_token') || u.hash.match(/token=([^&]+)/)?.[1];
        if (token) {
          clearInterval(checkInterval);
          tycClient.setApiKey(token);
          saveConfig('tianyancha_api_key', token);
          loginWin.close();
          resolve({ success: true, token });
        }
      } catch (e) {}
    }
  });
});

// 查询企业工商注册信息（带缓存）
ipcMain.handle('query-business-info', async (event, companyName) => {
  // 先查缓存
  const cached = companyCache.getCached(companyName);
  if (cached) return { ...cached, _fromCache: true };

  if (!tycClient.isReady()) return null;
  try {
    const result = await tycClient.queryByStoreName(companyName);
    if (result) {
      companyCache.setCache(companyName, result);
    }
    return result;
  } catch (e) {
    console.error('天眼查查询失败:', e.message);
    return null;
  }
});

// 按区域搜索餐饮企业（天眼查，支持行业代码+地区代码，带区域缓存）
ipcMain.handle('tyc-search-region', async (event, region, pages, adcode) => {
  if (!tycClient.isReady()) return [];

  // 先检查区域缓存
  const cacheKey = adcode || region;
  const cached = companyCache.getRegionCached(cacheKey);
  if (cached && cached.results && cached.results.length > 0) {
    console.log(`区域缓存命中: ${cacheKey} (${cached.results.length}条)`);
    return cached.results;
  }

  try {
    let results;
    if (adcode) {
      const regionCode = '00' + adcode;
      results = await tycClient.searchByIndustryRegionMultiPage('餐饮', '62', regionCode, pages || 10);
    } else {
      results = await tycClient.searchCompanyMultiPage(region + ' 餐饮', pages || 10);
    }

    // 缓存搜索结果
    if (results && results.length > 0) {
      companyCache.setRegionCache(cacheKey, results);
      // 同时缓存每家企业的基本信息
      results.forEach(item => {
        if (item.name && item.regDate) {
          const existing = companyCache.getCached(item.name);
          if (!existing) {
            companyCache.setCache(item.name, item);
          }
        }
      });
    }

    return results || [];
  } catch (e) {
    console.error('天眼查区域搜索失败:', e.message);
    return [];
  }
});

// 获取单个企业的地址（带缓存）
ipcMain.handle('tyc-get-address', async (event, companyName) => {
  // 先查缓存中是否有地址
  const cached = companyCache.getCached(companyName);
  if (cached && cached.address) return cached.address;

  if (!tycClient.isReady()) return '';
  try {
    const address = await tycClient.getCompanyAddress(companyName);
    if (address) {
      // 更新缓存加入地址
      const existing = cached || {};
      companyCache.setCache(companyName, { ...existing, address });
    }
    return address;
  } catch (e) {
    return '';
  }
});

// 获取缓存统计
ipcMain.handle('cache-stats', () => {
  return companyCache.getCacheStats();
});

// 清空缓存
ipcMain.handle('cache-clear', () => {
  companyCache.clearCache();
  return { success: true };
});

// 批量检查缓存
ipcMain.handle('cache-check-batch', (event, names) => {
  return companyCache.getCachedBatch(names);
});

// 保存坐标到缓存
ipcMain.handle('save-coords', (event, name, lng, lat) => {
  const existing = companyCache.getCached(name) || {};
  companyCache.setCache(name, { ...existing, lng, lat });
  return { success: true };
});

// 获取所有缓存的企业数据（启动时加载）
ipcMain.handle('cache-get-all', () => {
  const { getCacheAll } = require('./data/cache');
  return getCacheAll();
});

// 导入爱企查/天眼查Excel文件到缓存
ipcMain.handle('import-excel', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: '导入企业数据Excel',
    filters: [
      { name: 'Excel文件', extensions: ['xls', 'xlsx', 'csv'] }
    ],
    properties: ['openFile']
  });

  if (result.canceled || result.filePaths.length === 0) {
    return { success: false, error: '取消选择' };
  }

  const filePath = result.filePaths[0];

  try {
    const XLSX = require('xlsx');
    const wb = XLSX.readFile(filePath);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    // 找到表头行（包含"企业名称"的行）
    let headerIdx = -1;
    for (let i = 0; i < Math.min(rows.length, 5); i++) {
      if (rows[i] && rows[i].includes('企业名称')) {
        headerIdx = i;
        break;
      }
    }

    if (headerIdx === -1) {
      return { success: false, error: '未找到有效表头（需包含"企业名称"列）' };
    }

    const headers = rows[headerIdx];
    const colIdx = (name) => headers.indexOf(name);

    let imported = 0;
    let newlyAdded = 0;
    const newNames = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[colIdx('企业名称')]) continue;

      const item = {
        name: row[colIdx('企业名称')] || '',
        regDate: row[colIdx('成立日期')] || '',
        legalPerson: row[colIdx('法定代表人')] || '',
        regCapital: row[colIdx('注册资本')] || '',
        status: row[colIdx('经营状态')] || '',
        creditCode: row[colIdx('统一社会信用代码')] || '',
        type: row[colIdx('企业类型')] || '',
        scope: (row[colIdx('经营范围')] || '').substring(0, 200),
        address: row[colIdx('注册地址')] || '',
        phone: row[colIdx('电话')] || '',
        province: row[colIdx('所属省份')] || '',
        city: row[colIdx('所属城市')] || '',
        district: row[colIdx('所属区县')] || ''
      };

      // 统计是否为新增（之前不存在）
      const existing = companyCache.getCached(item.name);
      if (!existing) {
        newlyAdded++;
        newNames.push(item.name);
      }
      companyCache.setCache(item.name, item);
      imported++;
    }

    // 统计去重
    const totalAfter = companyCache.getCacheStats().total;
    const newAdded = totalAfter - (totalAfter - imported); // 实际就是imported，但重复的会覆盖

    return { success: true, count: imported, newlyAdded, newNames, file: path.basename(filePath), totalInCache: totalAfter };
  } catch (e) {
    return { success: false, error: e.message };
  }
});