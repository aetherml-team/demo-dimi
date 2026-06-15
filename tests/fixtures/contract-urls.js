/** Three contract deep-link scenarios for Documents URL param tests. */
const CONTRACT_URLS = [
  {
    name: 'fully custom contract',
    path:
      '/?view=documents&type=Contract&a=Sofia&b=Mateo&venue=Villa%20Erba&city=Lake%20Como&date=Sep%2012%2C%202026&ref=DEMO-001',
    expect: {
      titleContains: ['Sofia', 'Mateo'],
      metaContains: ['Villa Erba', 'Lake Como', 'Sep 12, 2026'],
      ref: 'DEMO-001',
      hasFullTerms: true,
    },
  },
  {
    name: 'couple alias with project pricing',
    path:
      '/?view=documents&type=Contract&couple=Lucia%20%26%20Daniel&venue=Rosewood%20Terrace&city=San%20Miguel&project=f3',
    expect: {
      titleContains: ['Lucia', 'Daniel'],
      metaContains: ['Rosewood Terrace', 'San Miguel'],
      hasPaymentSchedule: true,
      hasFullTerms: true,
    },
  },
  {
    name: 'short-form template with partial override',
    path: '/?view=documents&type=Contract&project=f5&template=Short-form&a=Isabella',
    expect: {
      titleContains: ['Isabella', 'Juan Carlos'],
      refSuffix: '-CS',
      hasFullTerms: false,
    },
  },
];

module.exports = { CONTRACT_URLS };
