import { auth, db, body, send, fail } from '../lib/backend.js';
import { expense, validMonth, amountInRupees } from '../lib/domain.js';
export default async function handler(req, res) {
  try {
    const { user, token } = await auth(req);
    if (req.method === 'GET') {
      let rows = [];
      for (let offset = 0; ; offset += 1000) {
        const page = await db(`expenses?select=*&order=date.desc,id.desc&limit=1000&offset=${offset}`, token);
        rows.push(...page);
        if (page.length < 1000) break;
        if (offset >= 99000) throw Error('Too many records. Please contact the project administrator.');
      }
      const budgets = await db('budgets?select=*', token);
      return send(res, 200, {
        rows,
        budgets,
      });
    }
    const v = await body(req);
    if (req.method === 'POST' && v.kind === 'budget') {
      if (!validMonth(v.month)) throw Error('Choose a valid month.');
      const amount = amountInRupees(v.amount);
      return send(
        res,
        200,
        await db('budgets?on_conflict=user_id,month', token, 'POST', {
          user_id: user.id,
          month: v.month,
          amount,
        }),
      );
    }
    if (req.method === 'POST')
      return send(
        res,
        201,
        await db('expenses', token, 'POST', {
          ...expense(v),
          user_id: user.id,
        }),
      );
    if (!/^[0-9a-f-]{36}$/i.test(v.id || '')) throw Error('Invalid expense ID.');
    if (req.method === 'PATCH')
      return send(res, 200, await db(`expenses?id=eq.${v.id}`, token, 'PATCH', expense(v)));
    if (req.method === 'DELETE') return send(res, 200, await db(`expenses?id=eq.${v.id}`, token, 'DELETE'));
    send(res, 405, {
      error: 'Method not allowed.',
    });
  } catch (e) {
    fail(res, e);
  }
}
