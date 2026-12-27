export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "We can't reach the server. Check your internet and try again.");
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* the server sent something that is not JSON */
  }
  if (!res.ok && !data && [404, 405].includes(res.status)) {
    throw new ApiError(res.status, "This page isn't connected to its server. The site is still being set up.");
  }
  if (!res.ok) throw new ApiError(res.status, data?.error || 'Something went wrong on our side. Try again.');
  return data;
}
