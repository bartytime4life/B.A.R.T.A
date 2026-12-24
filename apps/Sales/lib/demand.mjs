import { request } from 'node:http';

function label(value, limit) {
  return typeof value === 'string' && value.length > 0 &&
    value.length <= limit && value === value.trim();
}

// Validate the entire order before sending its first line. Demand Desk deduplicates
// by source + id. Both the key and the line order must be frozen before the first POST.
export function demandPayloads(order, deskId) {
  if (typeof deskId !== 'string' || !/^[-a-z0-9_]{1,60}$/.test(deskId)) {
    throw Error('Set a valid Demand Desk ID.');
  }
  if (!label(order?.key, 100) || !label(order.id, 60) || !Array.isArray(order.lines) || !order.lines.length) {
    throw Error('A saved order with at least one line is required.');
  }
  const { customerId, shipTo, dueDate } = order;
  if (customerId && (typeof customerId !== 'string' || !/^CUS-\d{4,9}$/.test(customerId))) {
    throw Error('Use a Ledger customer ID or leave it blank.');
  }
  if (shipTo && (typeof shipTo !== 'string' || shipTo.length > 300)) {
    throw Error('The shipping address must fit in 300 characters.');
  }
  if (typeof dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) ||
      !Number.isFinite(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0, 10) !== dueDate) {
    throw Error('Use a valid delivery date.');
  }
  return order.lines.map(({ item, qty, price }, i) => {
    if (!label(item, 120) || !Number.isInteger(qty) || qty < 1 || qty > 1e9 ||
        !Number.isInteger(price) || price < 0 || price > 1e9) {
      throw Error(`Check the product name, quantity and unit price on line ${i + 1}.`);
    }
    return {
      id: deskId,
      action: {
        source: 'Sales', id: `${order.key}-${i + 1}`, item, qty, price, date: dueDate,
        orderReference: order.id,
        ...(customerId && { customer: customerId }),
        ...(shipTo && { shipTo })
      }
    };
  });
}

function rejection(status, data) {
  if (status === 401) return 'Check the POS token on Sales and Demand Desk.';
  if (status === 404) return 'Check the configured desk ID and port.';
  if (status === 503) return 'Demand Desk is paused. Retry when it resumes.';
  if (data === 'Conflicting sale ID') return 'This line ID has different details in Demand Desk. Review the original sale.';
  return 'Demand Desk did not confirm this line. Check its status before retrying.';
}

// The production desk accepts POS traffic only on numeric IPv4 loopback.
// Use a direct connection, never follow redirects and never copy upstream
// response text or HTTP errors into the user-visible sync status.
export async function sendSale(payload, { token, port = 4387 }) {
  if (typeof token !== 'string' || !/^[!-~]+$/.test(token)) throw Error('Set a valid POS token.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Set a valid Demand Desk port.');
  const body = JSON.stringify(payload);
  const response = await new Promise((resolve, reject) => {
    const req = request({
      host: '127.0.0.1', port, path: '/api/pos', method: 'POST', agent: false,
      signal: AbortSignal.timeout(5000),
      headers: {
        'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body),
        Authorization: 'Bearer ' + token
      }
    }, res => {
      const chunks = [];
      let bytes = 0;
      res.on('data', chunk => {
        bytes += chunk.length;
        if (bytes > 4096) return res.destroy(new Error('Unexpected POS response size.'));
        chunks.push(chunk);
      });
      res.on('error', reject);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(Buffer.concat(chunks).toString()) });
        } catch {
          reject(new Error('Unexpected POS response.'));
        }
      });
    });
    req.on('error', reject);
    req.end(body);
  }).catch(() => {
    throw Error('No confirmation from Demand Desk. Check that it is running and retry this order.');
  });
  const { status, data } = response;
  if (status === 200 && data?.duplicate === true) return { duplicate: true };
  if (status === 200 && Number.isSafeInteger(data?.version) && data.version > 0) return { duplicate: false };
  // Only known validation errors can unlock edits on a first attempt. This
  // cannot clear an earlier ambiguous attempt, or any already accepted line.
  if (status === 400 && typeof data === 'string') {
    if (data === 'Sale must match a finished product') {
      throw Object.assign(Error('Use the exact finished product name in Demand Desk.'), { rejected: true });
    }
    // Desk first bounds the week at 1..1e9 and then at 1..horizon (up to 520).
    const maxWeek = Number(/^Expected an integer from 1 to (\d+)$/.exec(data)?.[1]);
    if (data === 'Set a planning Monday before using dates.' ||
        maxWeek === 1e9 || (maxWeek >= 1 && maxWeek <= 520)) {
      throw Object.assign(Error('Check Week 1 Monday and the delivery date against the planning horizon.'), { rejected: true });
    }
  }
  throw Error(rejection(status, data));
}
