/**
 * What to do with the transactions of an account or of a category that is deleted, as the API takes it in the address:
 * one of the two, as it refuses both together.
 */
export type TransactionsChoice = { deleteTransactions: true } | { moveTransactionsTo: string };
