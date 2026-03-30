const User = require('../models/mongodb/User');
const Transaction = require('../models/mongodb/Transaction');

/**
 * Add coins to a user's balance.
 * Records a Transaction document for audit trail.
 */
async function addCoins(userId, amount, type = 'coin_purchase', meta = {}) {
  const user = await User.findByIdAndUpdate(
    userId,
    {
      $inc: {
        'coins.balance': amount,
        'coins.totalEarned': amount,
      },
    },
    { new: true }
  );

  if (!user) throw new Error('User not found');

  await Transaction.create({
    user: userId,
    type,
    amount: +amount,
    balanceAfter: user.coins.balance,
    meta,
  });

  return {
    balance: user.coins.balance,
    totalEarned: user.coins.totalEarned,
    totalSpent: user.coins.totalSpent,
  };
}

/**
 * Deduct coins from a user's balance.
 * Throws if insufficient balance.
 */
async function deductCoins(userId, amount, type = 'gift_sent', meta = {}) {
  const user = await User.findById(userId);
  if (!user) throw new Error('User not found');
  if (user.coins.balance < amount) {
    throw new Error(`Insufficient coins. Balance: ${user.coins.balance}, Required: ${amount}`);
  }

  user.coins.balance -= amount;
  user.coins.totalSpent += amount;
  await user.save();

  await Transaction.create({
    user: userId,
    type,
    amount: -amount,
    balanceAfter: user.coins.balance,
    meta,
  });

  return {
    balance: user.coins.balance,
    totalEarned: user.coins.totalEarned,
    totalSpent: user.coins.totalSpent,
  };
}

module.exports = { addCoins, deductCoins };
