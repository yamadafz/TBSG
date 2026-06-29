const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getStores: (filters) => ipcRenderer.invoke('get-stores', filters),
  addStore: (store) => ipcRenderer.invoke('add-store', store),
  deleteStore: (id) => ipcRenderer.invoke('delete-store', id),
  updateStore: (store) => ipcRenderer.invoke('update-store', store),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  ipLocate: (amapKey) => ipcRenderer.invoke('ip-locate', amapKey),
  regeo: (amapKey, lng, lat) => ipcRenderer.invoke('regeo', amapKey, lng, lat),
  systemLocate: () => ipcRenderer.invoke('system-locate'),
  searchNearby: (amapKey, lng, lat, radius, keyword, maxPages) => ipcRenderer.invoke('search-nearby', amapKey, lng, lat, radius, keyword, maxPages),
  searchPoi: (amapKey, city, keyword, maxPages) => ipcRenderer.invoke('search-poi', amapKey, city, keyword, maxPages),
  queryBusinessInfo: (companyName) => ipcRenderer.invoke('query-business-info', companyName),
  tycSearchRegion: (region, pages, adcode) => ipcRenderer.invoke('tyc-search-region', region, pages, adcode),
  tycGetAddress: (companyName) => ipcRenderer.invoke('tyc-get-address', companyName),
  // 天眼查
  tycSetKey: (key) => ipcRenderer.invoke('tyc-set-key', key),
  tycCheckLogin: () => ipcRenderer.invoke('tyc-check-login'),
  tycTestConnection: () => ipcRenderer.invoke('tyc-test-connection'),
  tycMcpLogin: () => ipcRenderer.invoke('tyc-mcp-login'),
  // 配置
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (key, value) => ipcRenderer.invoke('save-config', key, value),
  // 缓存
  cacheStats: () => ipcRenderer.invoke('cache-stats'),
  cacheClear: () => ipcRenderer.invoke('cache-clear'),
  cacheCheckBatch: (names) => ipcRenderer.invoke('cache-check-batch', names),
  cacheGetAll: () => ipcRenderer.invoke('cache-get-all'),
  importExcel: () => ipcRenderer.invoke('import-excel'),
  saveCoords: (name, lng, lat) => ipcRenderer.invoke('save-coords', name, lng, lat)
});
