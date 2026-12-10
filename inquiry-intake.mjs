const DAY = 86_400_000;
const DAILY_SEND_ATTEMPTS = 40;

export function inquiryBudget(namespace, delay) {
  const budget = namespace.get(namespace.idFromName('acknowledgment-budget'));
  return budget.fetch('https://inquiry.internal/budget', {
    method: 'POST',
    body: JSON.stringify({delay})
  });
}

export async function reserveInquiry(namespace, fields) {
  const normalized = fields.map(value => value.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' '));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(normalized)));
  const key = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  const guard = namespace.get(namespace.idFromName(key));
  const response = await guard.fetch('https://inquiry.internal/claim', {method: 'POST'});
  if (response.status === 409) return null;
  if (!response.ok) throw new Error('Unable to reserve inquiry');
  const token = await response.text();
  return async () => {
    await guard.fetch('https://inquiry.internal/release', {method: 'POST', body: token});
  };
}

export class InquiryIntake {
  constructor(state) {
    this.storage = state.storage;
  }
  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === '/budget') {
      const {delay} = await request.json();
      const now = Date.now();
      const day = Math.floor(now / DAY);
      const allowed = await this.storage.transaction(async tx => {
        const budget = await tx.get('budget') || {day, attempts: 0, pauseUntil: 0};
        if (budget.day !== day) Object.assign(budget, {day, attempts: 0});
        if (delay !== undefined) {
          budget.pauseUntil = Math.max(budget.pauseUntil, now + delay);
        } else {
          if (budget.pauseUntil > now || budget.attempts >= DAILY_SEND_ATTEMPTS) return false;
          budget.attempts++;
        }
        await tx.put('budget', budget);
        return true;
      });
      return new Response(null, {status: allowed ? 204 : 429});
    }
    if (path === '/release') {
      const token = await request.text();
      await this.storage.transaction(async tx => {
        const claim = await tx.get('claim');
        if (claim?.token === token) await tx.delete('claim');
      });
      return new Response(null, {status: 204});
    }
    const now = Date.now();
    const token = crypto.randomUUID();
    await this.storage.setAlarm(now + DAY);
    const accepted = await this.storage.transaction(async tx => {
      const claim = await tx.get('claim');
      if (claim?.expires > now) return false;
      await tx.put('claim', {token, expires: now + DAY});
      return true;
    });
    return accepted ? new Response(token) : new Response(null, {status: 409});
  }
  async alarm() {
    const claim = await this.storage.get('claim');
    if (claim?.expires > Date.now()) await this.storage.setAlarm(claim.expires);
    else await this.storage.delete('claim');
  }
}
