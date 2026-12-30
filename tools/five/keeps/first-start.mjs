// Extend only the member edition that has Kept draws. Preserve the earlier
// standalone package and its wire contract for recovery.
function change(source, from, to) {
  if (source.split(from).length !== 2)
    throw Error("Review Spin start hook: " + from);
  return source.replace(from, () => to);
}
export function declaration(source) {
  const key = "requestId:z.string().length(36).optional()";
  return change(source, key, key + ",keepOnStart:z.literal(true).optional()");
}
export function storage(source) {
  const key = "if(input.requestId!==undefined){";
  const save =
    "sql.exec('INSERT INTO composer_spin_starts(request_hash,session_id) VALUES (?,?)',state.startKey,args[0])";
  return (
    "import {prepareShelf} from './kept.mjs'\n" +
    change(
      change(
        source,
        key,
        `
    if(input.keepOnStart!==undefined && (input.keepOnStart!==true || !input.requestId))return {status:400,error:'Check the start request.'}
    ${key}
    if(input.keepOnStart){
      state.shelf=await secretHash(memberKey(actor.memberId),'spin-bookmarks-v1')
      prepareShelf(sql)
    }`,
      ),
      save,
      `${save}
                if(state.shelf)sql.exec('INSERT INTO spin_bookmarks(shelf,draw_id) VALUES (?,?)',state.shelf,args[0])`,
    )
  );
}
