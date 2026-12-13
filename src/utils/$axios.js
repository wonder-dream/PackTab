import axios from "axios";
import { APP_CONFIG } from './appConfig.js';

// 创建独立的 axios 实例，避免污染全局默认值
const httpClient = axios.create({
  baseURL: APP_CONFIG.API_BASE_URL,
  timeout: APP_CONFIG.API_TIMEOUT || 15000
});

export default httpClient;
