// The measures and periods both scripts use.
const now = new Date()
const Y = now.getUTCFullYear()
export const YEARS = Array.from({ length: Y - 2013 }, (_, i) => 2014 + i)
export const QUARTERS = []
for (let y = 2018; y <= Y; y++) for (let q = 1; q <= 4; q++) if (Date.UTC(y, q * 3 - 2, 15) <= +now) QUARTERS.push(`${y}Q${q}`)

export const FLOWS = {
  USD: `Revenues RevenueFromContractWithCustomerExcludingAssessedTax RevenueFromContractWithCustomerIncludingAssessedTax SalesRevenueNet RevenuesNetOfInterestExpense
    InterestIncomeExpenseNet NoninterestIncome CostOfRevenue CostOfGoodsAndServicesSold GrossProfit ResearchAndDevelopmentExpense SellingGeneralAndAdministrativeExpense
    GeneralAndAdministrativeExpense SellingAndMarketingExpense OperatingIncomeLoss IncomeTaxExpenseBenefit NetIncomeLoss NetIncomeLossAvailableToCommonStockholdersBasic ProfitLoss InterestExpense
    IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments`.split(/\s+/),
  'USD-per-shares': 'EarningsPerShareDiluted EarningsPerShareBasicAndDiluted CommonStockDividendsPerShareDeclared'.split(' '),
  shares: 'WeightedAverageNumberOfDilutedSharesOutstanding'.split(' '),
}
// The cash flow statement adds up from the start of the year, so only whole years come from here.
export const YEARLY = `NetCashProvidedByUsedInOperatingActivities NetCashProvidedByUsedInOperatingActivitiesContinuingOperations PaymentsToAcquirePropertyPlantAndEquipment PaymentsToAcquireProductiveAssets
  PaymentsForRepurchaseOfCommonStock PaymentsOfDividendsCommonStock PaymentsOfDividends ShareBasedCompensation DepreciationDepletionAndAmortization DepreciationAndAmortization
  NetCashProvidedByUsedInInvestingActivities NetCashProvidedByUsedInFinancingActivities`.split(/\s+/)
export const POINTS = `Assets AssetsCurrent Liabilities LiabilitiesCurrent StockholdersEquity StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest CashAndCashEquivalentsAtCarryingValue
  CashCashEquivalentsAndShortTermInvestments ShortTermInvestments MarketableSecuritiesCurrent AvailableForSaleSecuritiesDebtSecuritiesCurrent LongTermDebtNoncurrent LongTermDebt LongTermDebtCurrent DebtCurrent
  LongTermDebtAndCapitalLeaseObligations InventoryNet Goodwill`.split(/\s+/)

