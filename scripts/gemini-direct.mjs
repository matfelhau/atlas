export function command({action, repository, issue, comment}) {
  if (action !== 'created' || repository?.full_name !== 'matfelhau/atlas'
    || issue?.number !== 310 || issue.state !== 'open' || issue.pull_request
    || comment?.user?.login !== 'matfelhau' || comment.user.type !== 'User') return null;
  const match = /^\/gemini (G[0-9]{2,6}) (restore|sync|profiles)$/.exec(comment.body);
  if (!match || Number(match[1].slice(1)) < 3) return null;
  return {id:match[1], topic:match[2]};
}

export function report(id, topic, text) {
  const clean = text.replace(/@/g,'＠').replace(/\r\n?/g,'\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g,'');
  const excerpt = clean.slice(0,2400).split('\n').map(line => '    ' + line).join('\n');
  return '**Gemini · ' + id + ' · ' + topic + '**\n\nRåd fra KI. Ingen tester er kjørt.\n\n'
    + excerpt + (clean.length > 2400 ? '\n\nSvar avkortet.' : '');
}

export async function pending(event, pages) {
  const task = command(event);
  if (!task) return null;
  for await (const page of pages) {
    for (const c of page.data) {
      if (c.user?.login === 'github-actions[bot]' && c.body?.startsWith('**Gemini · ' + task.id + ' · ')) return null;
      if (c.id < event.comment.id && command({...event, comment:c})?.id === task.id) return null;
    }
  }
  return task;
}
