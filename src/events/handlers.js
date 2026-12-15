// Inbox dedup makes a plain INSERT safe; tenant context is the new company
export const handlers = {
  'identity.company.created': (client, event) =>
    client.query('INSERT INTO companies (id) VALUES ($1)', [event.data.companyId]),
};
