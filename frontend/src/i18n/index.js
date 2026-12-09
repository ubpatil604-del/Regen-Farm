import en from './en.json';
import kn from './kn.json';

export const DICTIONARIES = { en, kn };

function getNested(obj, path) {
  return path.split('.').reduce((acc, part) => {
    if (acc && typeof acc === 'object' && part in acc) {
      return acc[part];
    }
    return undefined;
  }, obj);
}

export function translate(lang, key, vars = {}) {
  const activeDict = DICTIONARIES[lang] || DICTIONARIES.en;
  let template = getNested(activeDict, key);
  if (template === undefined) {
    template = getNested(DICTIONARIES.en, key);
  }
  if (typeof template !== 'string') {
    return key;
  }
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : ''
  );
}
