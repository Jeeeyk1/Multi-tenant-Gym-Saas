import appConfig from '../../app.json';
import { LANDING_URL } from './env';

export const TERMS_URL = `${LANDING_URL}/terms`;
export const PRIVACY_URL = `${LANDING_URL}/privacy`;
export const VERSOLUTIONS_URL = 'https://getversolutions.com';
export const APP_VERSION = appConfig.expo.version;
