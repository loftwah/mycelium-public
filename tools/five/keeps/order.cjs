// A sandbox can refuse sessionStorage before any draw has been loaded.
// In that case this frame owns only the live draw. Keep file transfer available.
// If a store DID open, retain Maestro's failure path on a failed removal.
module.exports = function order(source) {
  const replace = (needle, replacement) => {
    if (source.split(needle).length !== 2) throw Error("Review Spin order hook " + needle)
    source = source.replace(needle, () => replacement)
  }
  replace("let state, slots, frame;", `let state, slots, frame;
  let orderStore;
  const saveHint = 'Save progress in Draw files before you reload or leave.';
  try {
    const store = window.sessionStorage;
    store.getItem(key);
    orderStore = store;
  } catch {
    find('storage').textContent = saveHint;
  }`)
  replace('JSON.parse(sessionStorage.getItem(key))', 'JSON.parse(orderStore?.getItem(key) ?? "null")')
  replace("sessionStorage.removeItem(key);\n    } catch", "orderStore?.removeItem(key);\n    } catch")
  replace("sessionStorage.setItem(key, JSON.stringify(state));", "orderStore?.setItem(key, JSON.stringify(state));")
  replace("find('notice').textContent = '';", "find('notice').textContent = orderStore ? '' : saveHint;")
  replace("find('result').textContent = '';", `find('result').textContent = '';
    find('progress').textContent = '';
    find('meter').value = 0;
    find('notice').textContent = '';
    find('left').textContent = '';
    find('file-current').textContent = '';`)
  return source
}
