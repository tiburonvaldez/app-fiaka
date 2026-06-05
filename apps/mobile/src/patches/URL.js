/**
 * Drop-in replacement for react-native/Libraries/Blob/URL.js
 * Redirected via metro.config.js resolveRequest to bypass Hermes stub getters.
 */

import NativeBlobModule from 'react-native/Libraries/Blob/NativeBlobModule';

export class URLSearchParams {
  constructor(init) {
    this._params = [];
    if (init == null) return;
    if (typeof init === 'string') {
      const str = init.startsWith('?') ? init.slice(1) : init;
      if (str) {
        str.split('&').forEach(pair => {
          const idx = pair.indexOf('=');
          if (idx > -1) {
            this._params.push([decodeURIComponent(pair.slice(0, idx)), decodeURIComponent(pair.slice(idx + 1))]);
          } else if (pair) {
            this._params.push([decodeURIComponent(pair), '']);
          }
        });
      }
    } else if (Array.isArray(init)) {
      init.forEach(([k, v]) => this._params.push([String(k), String(v)]));
    } else if (typeof init === 'object') {
      Object.keys(init).forEach(k => this._params.push([k, String(init[k])]));
    }
  }

  append(name, value) { this._params.push([String(name), String(value)]); }
  delete(name) { this._params = this._params.filter(([k]) => k !== String(name)); }
  get(name) { const p = this._params.find(([k]) => k === String(name)); return p ? p[1] : null; }
  getAll(name) { return this._params.filter(([k]) => k === String(name)).map(([, v]) => v); }
  has(name) { return this._params.some(([k]) => k === String(name)); }
  set(name, value) {
    const n = String(name), v = String(value);
    let found = false;
    this._params = this._params.filter(([k]) => {
      if (k === n) { if (!found) { found = true; return true; } return false; }
      return true;
    });
    if (found) { const idx = this._params.findIndex(([k]) => k === n); this._params[idx] = [n, v]; }
    else { this._params.push([n, v]); }
  }
  sort() { this._params.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0); }
  keys() { return this._params.map(([k]) => k)[Symbol.iterator](); }
  values() { return this._params.map(([, v]) => v)[Symbol.iterator](); }
  entries() { return this._params[Symbol.iterator](); }
  forEach(cb, thisArg) { this._params.forEach(([k, v]) => cb.call(thisArg, v, k, this)); }
  toString() { return this._params.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&'); }
  [Symbol.iterator]() { return this._params[Symbol.iterator](); }
  get size() { return this._params.length; }
}

let BLOB_URL_PREFIX = null;
if (
  NativeBlobModule &&
  typeof NativeBlobModule.getConstants().BLOB_URI_SCHEME === 'string'
) {
  const constants = NativeBlobModule.getConstants();
  BLOB_URL_PREFIX = constants.BLOB_URI_SCHEME + ':';
  if (typeof constants.BLOB_URI_HOST === 'string') {
    BLOB_URL_PREFIX += `//${constants.BLOB_URI_HOST}/`;
  }
}

function validateBaseUrl(url) {
  return /^(?:(?:(?:https?|ftp):)?\/\/)(?:(?:[1-9]\d?|1\d\d|2[01]\d|22[0-3])(?:\.(?:1?\d{1,2}|2[0-4]\d|25[0-5])){2}(?:\.(?:[1-9]\d?|1\d\d|2[0-4]\d|25[0-4]))|(?:(?:[a-z0-9¡-￿][a-z0-9¡-￿_-]{0,62})?[a-z0-9¡-￿]\.)*(?:[a-z¡-￿]{2,}\.?))(?::\d{2,5})?(?:[/?#]\S*)?$/.test(url);
}

function parseHref(urlStr) {
  var str = String(urlStr || '');
  var hashIdx = str.indexOf('#');
  var hash = hashIdx > -1 ? str.slice(hashIdx) : '';
  var withoutHash = hashIdx > -1 ? str.slice(0, hashIdx) : str;
  var searchIdx = withoutHash.indexOf('?');
  var search = searchIdx > -1 ? withoutHash.slice(searchIdx) : '';
  var withoutSearch = searchIdx > -1 ? withoutHash.slice(0, searchIdx) : withoutHash;
  var protoEnd = withoutSearch.indexOf('://');
  var protocol = protoEnd > -1 ? withoutSearch.slice(0, protoEnd + 1) : '';
  var rest = protoEnd > -1 ? withoutSearch.slice(protoEnd + 3) : withoutSearch;
  var slashIdx = rest.indexOf('/');
  var authority = slashIdx > -1 ? rest.slice(0, slashIdx) : rest;
  var pathname = slashIdx > -1 ? rest.slice(slashIdx) : '/';
  var portIdx = authority.lastIndexOf(':');
  var hostname = portIdx > -1 ? authority.slice(0, portIdx) : authority;
  var port = portIdx > -1 ? authority.slice(portIdx + 1) : '';
  return { protocol: protocol, hostname: hostname, port: port, pathname: pathname, search: search, hash: hash };
}

export class URL {
  constructor(url, base) {
    let baseUrl = null;
    if (!base || validateBaseUrl(url)) {
      this._url = url;
      if (this._url.includes('#')) {
        const split = this._url.split('#');
        const beforeHash = split[0];
        const website = beforeHash.split('://')[1];
        if (website && !website.includes('/')) {
          this._url = split.join('/#');
        }
      }
      if (
        !this._url.endsWith('/') &&
        !(this._url.includes('?') || this._url.includes('#'))
      ) {
        this._url += '/';
      }
    } else {
      if (typeof base === 'string') {
        baseUrl = base;
        if (!validateBaseUrl(baseUrl)) {
          throw new TypeError(`Invalid base URL: ${baseUrl}`);
        }
      } else {
        baseUrl = base.toString();
      }
      if (baseUrl.endsWith('/')) {
        baseUrl = baseUrl.slice(0, baseUrl.length - 1);
      }
      if (!url.startsWith('/')) {
        url = `/${url}`;
      }
      if (baseUrl.endsWith(url)) {
        url = '';
      }
      this._url = `${baseUrl}${url}`;
    }
    this._searchParamsInstance = null;
  }

  static createObjectURL(blob) {
    if (BLOB_URL_PREFIX === null) {
      throw new Error('Cannot create URL for blob!');
    }
    return `${BLOB_URL_PREFIX}${blob.data.blobId}?offset=${blob.data.offset}&size=${blob.size}`;
  }

  static revokeObjectURL(url) {}

  get hash() { return parseHref(this._url).hash; }
  set hash(_) {}
  get host() {
    const p = parseHref(this._url);
    return p.port ? p.hostname + ':' + p.port : p.hostname;
  }
  set host(_) {}
  get hostname() { return parseHref(this._url).hostname; }
  set hostname(_) {}
  get href() { return this.toString(); }
  set href(_) {}
  get origin() {
    const p = parseHref(this._url);
    return p.protocol + '//' + (p.port ? p.hostname + ':' + p.port : p.hostname);
  }
  get password() { return ''; }
  set password(_) {}
  get pathname() { return parseHref(this._url).pathname; }
  set pathname(_) {}
  get port() { return parseHref(this._url).port; }
  set port(_) {}
  get protocol() { return parseHref(this._url).protocol; }
  set protocol(_) {}
  get search() { return parseHref(this._url).search; }
  set search(_) {}
  get username() { return ''; }
  set username(_) {}

  get searchParams() {
    if (this._searchParamsInstance == null) {
      this._searchParamsInstance = new URLSearchParams();
    }
    return this._searchParamsInstance;
  }

  toJSON() { return this.toString(); }

  toString() {
    if (this._searchParamsInstance === null) {
      return this._url;
    }
    const instanceString = this._searchParamsInstance.toString();
    const separator = this._url.indexOf('?') > -1 ? '&' : '?';
    return this._url + separator + instanceString;
  }
}
