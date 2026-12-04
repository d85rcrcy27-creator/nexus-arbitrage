// Chains the executor can be deployed to, with the Aave V3 pool the constructor needs.
// BNB Chain has no Aave V3 pool, so flash-loan execution is not offered there.
export const DEPLOY_CHAINS = [
  {
    id: 'arbitrum',
    label: 'Arbitrum One',
    native: 'ETH',
    pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
    explorer: 'https://arbiscan.io',
  },
  {
    id: 'base',
    label: 'Base',
    native: 'ETH',
    pool: '0xA238Dd80C259a72e81d7e4664a9801593F98d1c5',
    explorer: 'https://basescan.org',
  },
  {
    id: 'polygon',
    label: 'Polygon PoS',
    native: 'POL',
    pool: '0x794a61358D6845594F94dc1DB02A252b5b4814aD',
    explorer: 'https://polygonscan.com',
  },
  {
    id: 'ethereum',
    label: 'Ethereum',
    native: 'ETH',
    pool: '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2',
    explorer: 'https://etherscan.io',
  },
  {
    id: 'bnb',
    label: 'BNB Chain',
    native: 'BNB',
    pool: '',
    explorer: 'https://bscscan.com',
  },
];

export const chainById = (id) => DEPLOY_CHAINS.find((chain) => chain.id === id) || DEPLOY_CHAINS[0];