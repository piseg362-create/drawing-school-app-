export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "https://backend-for-drawing-school.vercel.app"
).replace(/\/+$/, "");
export const LOGIN_URL = API_BASE_URL;
export const AUTH_LOGIN_API = `${API_BASE_URL}/api/auth/login`;
export const AUTH_REGISTER_API = `${API_BASE_URL}/api/auth/register`;
export const AUTH_FORGOT_PASSWORD_API = `${API_BASE_URL}/api/auth/forgot-password`;
export const AUTH_RESET_PASSWORD_API = `${API_BASE_URL}/api/auth/reset-password`;
export const WHATSAPP_VERIFY_SETUP_API = `${API_BASE_URL}/api/whatsapp/embedded-signup/send`;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (value) => EMAIL_REGEX.test(String(value || "").trim());

/**
 * Classifies a login/recovery identifier into email, mobileNumber, or businessName.
 */
export const buildAuthIdentifierPayload = (rawValue) => {
  const value = String(rawValue || "").trim();
  if (isValidEmail(value)) {
    return { key: "email", value, payload: { email: value } };
  }
  if (/^\+?\d+$/.test(value)) {
    return { key: "mobileNumber", value, payload: { mobileNumber: value } };
  }
  return { key: "businessName", value, payload: { businessName: value } };
};

export const storeAuthTokens = ({ accessToken, refreshToken } = {}) => {
  if (typeof window === "undefined") return;
  if (accessToken) {
    localStorage.setItem("accessToken", accessToken);
    localStorage.setItem("token", accessToken);
  }
  if (refreshToken) {
    localStorage.setItem("refreshToken", refreshToken);
  }
};

export const getWhatsAppUnlockToken = () => {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage?.getItem("whatsappUnlockToken") || null;
  } catch {
    return null;
  }
};

export const setWhatsAppUnlockToken = (token) => {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage?.setItem("whatsappUnlockToken", token);
    } else {
      window.sessionStorage?.removeItem("whatsappUnlockToken");
    }
  } catch {
    // Ignore storage write errors
  }
};

export const clearWhatsAppUnlockToken = () => {
  setWhatsAppUnlockToken(null);
};

export const clearAuthTokens = () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("token");
  clearWhatsAppUnlockToken();
  try {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      const userObj = JSON.parse(userStr);
      if (userObj && typeof userObj === "object") {
        delete userObj.accessToken;
        delete userObj.refreshToken;
        delete userObj.token;
        localStorage.setItem("user", JSON.stringify(userObj));
      }
    }
  } catch {
    // Ignore storage parse/write errors
  }
};

export const setServerIpAddress = (ip) => {
  if (typeof window !== "undefined") {
    window.serverIpAddress = ip;
    localStorage.setItem("serverIpAddress", ip);
  }
};

export const getServerIpAddress = () => {
  if (typeof window !== "undefined") {
    return window.serverIpAddress || localStorage.getItem("serverIpAddress");
  }
  return null;
};

export const getSystemId = () => {
  if (typeof window === "undefined") return null;
  try {
    const userStr = localStorage.getItem("user");
    if (!userStr) return null;
    const user = JSON.parse(userStr);
    return user?.systemUserId || user?.systemId || user?.userId || user?._id || user?.id || null;
  } catch (e) {
    return null;
  }
};

export const fetchApi = async (path, options = {}) => {
  const localhostUrl = `http://localhost:49215/api${path}`;
  console.log(localhostUrl, "path", path);
  
  // Inject multi-tenant system ID & WhatsApp Setup unlock token if present
  const systemId = getSystemId();
  const whatsappUnlockToken = getWhatsAppUnlockToken();
  const extraHeaders = {};
  if (systemId) {
    extraHeaders["x-system-id"] = String(systemId).trim();
  }
  if (whatsappUnlockToken) {
    extraHeaders["x-whatsapp-unlock-token"] = whatsappUnlockToken;
  }
  if (Object.keys(extraHeaders).length > 0) {
    options.headers = {
      ...(options.headers || {}),
      ...extraHeaders,
    };
  }

  try {
    // Attempt to connect to localhost first
    const res = await fetch(localhostUrl, options);
    return res;
  } catch (error) {
    // If localhost fails (e.g. network error, connection refused), fallback to the local IP
    const ip = getServerIpAddress();
    if (ip) {
      console.warn(`Localhost failed. Falling back to IP: ${ip}`);
      return fetch(`http://${ip}${path}`, options);
    }
    console.log(error);
    throw error;
  }
};
