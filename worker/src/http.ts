/** §17 the replies every endpoint gives: never cached, JSON for scripts, a 303 for a plain form. */
export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
export const redirect = (to: string) =>
  new Response(null, { status: 303, headers: { Location: to, 'Cache-Control': 'no-store' } });
/** a form sent by our script asks for JSON; a browser sending the form itself does not */
export const wantsJson = (req: Request) =>
  (req.headers.get('Accept') ?? '').includes('application/json');
