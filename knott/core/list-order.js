/** Optional presentation/entry ordering; never mutate a caller's array. */
export function orderedList(field, value) {
  if (field?.type !== 'list' || field.order !== 'alphabetical' || !Array.isArray(value)) return value;
  return [...value].sort((a,b)=>String(a).localeCompare(String(b),undefined,{sensitivity:'base',numeric:true}) || String(a).localeCompare(String(b)));
}

