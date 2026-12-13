// SPDX-License-Identifier: MIT or other
pragma solidity ^0.8.24;

// TEMPLATE. Deploy and audit it yourself before it touches real money.
//
// What this contract does, in one transaction:
//   1. Borrows `asset` from an Aave V3 pool (flash loan, no collateral).
//   2. Buys the base token on the cheaper venue, sells it on the dearer one.
//   3. Repays loan + premium, pays a profit share to feeRecipient, sends the rest to you.
//   4. Reverts the whole thing if profit after the premium is below `minProfit`.
//
// Because every step shares one transaction, the borrowed capital funds the swaps, the
// premium and the profit check. You never post collateral and you never need the notional
// in your wallet. Gas is the one cost that cannot come from the loan: it is paid in the
// chain's native coin by the sending account, and a revert still consumes it. That gas
// ceiling is exactly why step 4 exists - an unprofitable block costs gas, never principal.
//
// This is not a funding-carry executor. Funding accrues over hours; only a price
// dislocation between two venues can be opened and closed inside one block.

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
}

interface IPool {
    function flashLoanSimple(
        address receiverAddress,
        address asset,
        uint256 amount,
        bytes calldata params,
        uint16 referralCode
    ) external;
}

interface IFlashLoanSimpleReceiver {
    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address initiator,
        bytes calldata params
    ) external returns (bool);
}

contract AtomicArbExecutor is IFlashLoanSimpleReceiver {
    struct Route {
        address router; // venue router (Uniswap-style)
        address tokenIn;
        address tokenOut;
        uint256 minOut; // slippage floor for this hop
        bytes data; // pre-encoded swap calldata
    }

    IPool public immutable pool;
    address public immutable feeRecipient;
    uint256 public immutable feeBps; // profit share, taken from profit only, never upfront
    address public initiator;

    error NotPool();
    error NotInitiator();
    error Unprofitable(uint256 profit, uint256 minProfit);
    error Slippage();
    error FeeTooHigh();

    constructor(address pool_, address feeRecipient_, uint256 feeBps_) {
        if (feeBps_ > 2000) revert FeeTooHigh(); // hard cap at 20% of profit
        pool = IPool(pool_);
        feeRecipient = feeRecipient_;
        feeBps = feeBps_;
    }

    /// @notice Build and submit this call from the wallet that should receive the profit.
    /// @param asset borrowed asset (for example USDC)
    /// @param amount notional to borrow; size it to the liquidity you can actually fill
    /// @param buy hop that spends `asset` into the base token on the cheaper venue
    /// @param sell hop that sells the base token back into `asset` on the dearer venue
    /// @param minProfit profit in `asset` units below which the transaction reverts
    function run(
        address asset,
        uint256 amount,
        Route calldata buy,
        Route calldata sell,
        uint256 minProfit
    ) external {
        initiator = msg.sender;
        bytes memory params = abi.encode(buy, sell, minProfit);
        pool.flashLoanSimple(address(this), asset, amount, params, 0);
        initiator = address(0);
    }

    function executeOperation(
        address asset,
        uint256 amount,
        uint256 premium,
        address,
        bytes calldata params
    ) external returns (bool) {
        if (msg.sender != address(pool)) revert NotPool();

        (Route memory buy, Route memory sell, uint256 minProfit) =
            abi.decode(params, (Route, Route, uint256));

        _swap(asset, buy);
        _swap(buy.tokenOut, sell);

        uint256 owed = amount + premium;
        uint256 balance = IERC20(asset).balanceOf(address(this));
        if (balance < owed + minProfit) {
            revert Unprofitable(balance > owed ? balance - owed : 0, minProfit);
        }

        uint256 profit = balance - owed;
        uint256 cut = (profit * feeBps) / 10_000;

        IERC20(asset).approve(address(pool), owed);
        if (cut > 0) IERC20(asset).transfer(feeRecipient, cut);
        IERC20(asset).transfer(initiator, profit - cut);
        return true;
    }

    function _swap(address tokenIn, Route memory route) private {
        IERC20(tokenIn).approve(route.router, type(uint256).max);
        (bool ok, bytes memory ret) = route.router.call(route.data);
        if (!ok) {
            assembly {
                revert(add(ret, 0x20), mload(ret))
            }
        }
        if (IERC20(route.tokenOut).balanceOf(address(this)) < route.minOut) revert Slippage();
    }

    /// @notice Pull out tokens left behind by a partial fill.
    function sweep(address token) external {
        if (msg.sender != feeRecipient) revert NotInitiator();
        IERC20(token).transfer(feeRecipient, IERC20(token).balanceOf(address(this)));
    }
}