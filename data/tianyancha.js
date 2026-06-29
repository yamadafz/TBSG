/**
 * 天眼查 MCP 接口封装
 * 用于查询企业工商注册信息（成立日期、法人、注册资本等）
 * 认证方式：API Key (Bearer token)
 * 接口地址：POST https://mcp.tianyancha.com/v1
 */

const https = require('https');

class TianYanChaClient {
  constructor() {
    this.apiKey = '';
    this.sessionId = null;
    this.initialized = false;
  }

  setApiKey(key) {
    this.apiKey = key;
    this.sessionId = null;
    this.initialized = false;
  }

  isReady() {
    return !!this.apiKey;
  }

  // 发起 MCP JSON-RPC 调用
  async _call(method, params, id) {
    if (!this.apiKey) throw new Error('未设置API Key');

    const body = JSON.stringify({ jsonrpc: '2.0', id: id || Date.now(), method, params });
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${this.apiKey}`,
      'Accept': 'application/json',
      'Content-Length': Buffer.byteLength(body)
    };
    if (this.sessionId) headers['mcp-session-id'] = this.sessionId;

    return new Promise((resolve, reject) => {
      const req = https.request({
        hostname: 'mcp.tianyancha.com',
        path: '/v1',
        method: 'POST',
        headers
      }, (res) => {
        const sid = res.headers['mcp-session-id'];
        if (sid) this.sessionId = sid;

        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const json = JSON.parse(data);
            if (json.error) reject(new Error(json.error.message || 'MCP调用失败'));
            else resolve(json.result || json);
          } catch (e) {
            reject(new Error('响应解析失败: ' + data.substring(0, 100)));
          }
        });
      });
      req.on('error', reject);
      req.write(body);
      req.end();
    });
  }

  // 初始化MCP会话
  async init() {
    if (this.initialized && this.sessionId) return;

    await this._call('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'restaurant-info-tool', version: '1.0.0' }
    }, 1);

    this.initialized = true;
  }

  // 搜索企业（获取精确企业名称）
  async searchCompany(keyword, pageSize = 20, page = 1) {
    await this.init();
    const result = await this._call('tools/call', {
      name: 'search_companies',
      arguments: { query: keyword, page_size: pageSize, page: page }
    });
    return this._extractText(result);
  }

  // 多页搜索企业
  async searchCompanyMultiPage(keyword, totalPages = 5) {
    const allResults = [];
    for (let p = 1; p <= totalPages; p++) {
      const text = await this.searchCompany(keyword, 20, p);
      const results = this.parseSearchResults(text);
      if (results.length === 0) break;
      allResults.push(...results);
      if (results.length < 20) break;
    }
    return allResults;
  }

  // 按行业+地区搜索（精确搜索餐饮企业）
  async searchByIndustryRegion(query, industry, region, pageSize = 20, page = 1) {
    await this.init();
    const args = { query: query || '餐饮', page_size: pageSize, page: page };
    if (industry) args.industry = industry;
    if (region) args.region = region;
    const result = await this._call('tools/call', {
      name: 'search_companies_by_industry_region',
      arguments: args
    });
    return this._extractText(result);
  }

  // 按行业+地区多页搜索
  async searchByIndustryRegionMultiPage(query, industry, region, totalPages = 10) {
    const allResults = [];
    for (let p = 1; p <= totalPages; p++) {
      const text = await this.searchByIndustryRegion(query, industry, region, 20, p);
      const results = this.parseSearchResults(text);
      if (results.length === 0) break;
      allResults.push(...results);
      if (results.length < 20) break;
    }
    return allResults;
  }

  // 查询企业基本信息（需要精确企业名称）
  async getCompanyProfile(companyName) {
    await this.init();
    const result = await this._call('tools/call', {
      name: 'get_company_basic_profile',
      arguments: { company_name: companyName }
    });
    return this._extractText(result);
  }

  // 获取企业注册地址
  async getCompanyAddress(companyName) {
    const text = await this.getCompanyProfile(companyName);
    const addrMatch = text.match(/注册地址\s*[|｜]\s*([^|\n]+)/);
    return addrMatch ? addrMatch[1].trim() : '';
  }

  // 从MCP结果中提取文本
  _extractText(result) {
    if (!result) return '';
    if (result.content && Array.isArray(result.content)) {
      return result.content.map(c => c.text || '').join('\n');
    }
    if (typeof result === 'string') return result;
    return JSON.stringify(result);
  }

  // 从返回文本中解析关键工商字段
  parseBusinessFields(text) {
    if (!text) return null;

    const get = (field) => {
      const regex = new RegExp(field + '\\s*[|｜]\\s*([^|\\n]+)');
      const match = text.match(regex);
      return match ? match[1].trim() : '';
    };

    const regDate = get('成立日期');
    const legalPerson = get('法定代表人');
    const regCapital = get('注册资本');
    const status = get('登记状态');
    const creditCode = get('统一社会信用代码');
    const scope = get('经营范围');
    const companyType = get('企业类型');
    const companyName = get('企业名称');

    if (!regDate && !legalPerson && !creditCode) return null;

    return {
      name: companyName,
      regDate: regDate.replace(/\s*\d{2}:\d{2}:\d{2}\.\d+/, ''), // 去掉时间部分
      legalPerson,
      regCapital,
      status,
      creditCode,
      type: companyType,
      scope: scope.substring(0, 200)
    };
  }

  // 从搜索结果表格中提取第一条企业信息
  parseSearchResult(text) {
    if (!text) return null;
    const results = this.parseSearchResults(text);
    return results.length > 0 ? results[0] : null;
  }

  // 从搜索结果表格中提取所有企业信息
  parseSearchResults(text) {
    if (!text) return [];

    const rows = text.split('\n').filter(l => l.startsWith('|') && !l.includes('---') && !l.includes('企业名称') && !l.includes('# '));
    const results = [];

    for (const row of rows) {
      const cells = row.split('|').map(c => c.trim()).filter(c => c);
      if (cells.length < 6) continue;
      // 跳过序号行
      if (cells[0] === '#') continue;

      const name = cells[1] || '';
      const creditCode = cells[2] || '';
      const status = cells[3] || '';
      const legalPerson = cells[4] || '';
      const regCapital = cells[5] || '';
      let regDate = cells[6] || '';

      // 清理日期 "2025-02-21 00:00:00.0" -> "2025-02-21"
      const dateMatch = regDate.match(/(\d{4}-\d{2}-\d{2})/);
      regDate = dateMatch ? dateMatch[1] : '';

      if (!name || name === '#') continue;

      results.push({
        name,
        regDate,
        legalPerson,
        regCapital,
        status,
        creditCode,
        type: '',
        scope: ''
      });
    }

    return results;
  }

  // 一键查询：用店铺名搜索企业并获取工商信息
  async queryByStoreName(storeName) {
    try {
      // 先搜索企业（搜索结果中已包含成立日期）
      const searchText = await this.searchCompany(storeName, 3);
      const searchResult = this.parseSearchResult(searchText);
      if (searchResult && searchResult.regDate) {
        return searchResult;
      }

      // 如果搜索结果中没解析出来，尝试直接查详情
      const profileText = await this.getCompanyProfile(storeName);
      const fields = this.parseBusinessFields(profileText);
      if (fields && fields.regDate) return fields;

      return null;
    } catch (e) {
      console.error('天眼查查询失败:', storeName, e.message);
      return null;
    }
  }
}

module.exports = { TianYanChaClient };
