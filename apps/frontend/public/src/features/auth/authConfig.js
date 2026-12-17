/**
 * @typedef {{origin: string, issuer: string, clientId: string}} LocalAuthConfig Express serves this object only in local Keycloak mode.
 */
import '/auth/config.js';

/**
 * @type {LocalAuthConfig|null}
 */
export const localConfig = window.LOCAL_AUTH;
export const localAuthEnabled = Boolean(localConfig);
