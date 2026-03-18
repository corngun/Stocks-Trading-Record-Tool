import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Plus, Trash2, TrendingUp, TrendingDown, ArrowUp, ArrowDown, Download, Upload, ChevronLeft, ChevronRight } from 'lucide-react';
import * as XLSX from 'xlsx';

interface Transaction {
  id: string;
  type: 'buy' | 'sell';
  date: string;
  name: string;
  symbol: string;
  price: number;
  shares: number;
  fundingSource: 'family' | 'self';
}

const evaluateMath = (expr: string): number => {
  if (!expr) return 0;
  try {
    // Remove all spaces and invalid characters (only keep digits, operators, parens, dots)
    const sanitized = expr.replace(/[^0-9+\-*/().]/g, '');
    if (!sanitized) return 0;
    // Evaluate safely
    const result = new Function(`return ${sanitized}`)();
    return isNaN(result) || !isFinite(result) ? 0 : Number(result);
  } catch {
    return 0;
  }
};

export default function App() {
  const [familyFundingInput, setFamilyFundingInput] = useState<string>('');
  const [selfFundingInput, setSelfFundingInput] = useState<string>('');
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const familyFunding = useMemo(() => evaluateMath(familyFundingInput), [familyFundingInput]);
  const selfFunding = useMemo(() => evaluateMath(selfFundingInput), [selfFundingInput]);

  // Form state
  const [type, setType] = useState<'buy' | 'sell'>('buy');
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [price, setPrice] = useState<number | ''>('');
  const [shares, setShares] = useState<number | ''>('');
  const [fundingSource, setFundingSource] = useState<'family' | 'self'>('self');
  const [error, setError] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [filterSource, setFilterSource] = useState<'all' | 'family' | 'self'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 10;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const totalFunding = familyFunding + selfFunding;

  const summary = useMemo(() => {
    const result = {
      family: { totalCost: 0, totalRevenue: 0, totalRealizedProfit: 0 },
      self: { totalCost: 0, totalRevenue: 0, totalRealizedProfit: 0 },
      total: { totalCost: 0, totalRevenue: 0, totalRealizedProfit: 0 }
    };

    const inventory: Record<string, { shares: number, totalCost: number }> = {};
    
    // Sort transactions by date to process them in order
    const sortedTransactions = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    sortedTransactions.forEach(t => {
      const key = `${t.fundingSource}-${t.symbol}`;
      if (!inventory[key]) inventory[key] = { shares: 0, totalCost: 0 };

      if (t.type === 'buy') {
        const cost = t.price * t.shares;
        result[t.fundingSource].totalCost += cost;
        result.total.totalCost += cost;
        
        inventory[key].shares += t.shares;
        inventory[key].totalCost += cost;
      } else if (t.type === 'sell') {
        const revenue = t.price * t.shares;
        result[t.fundingSource].totalRevenue += revenue;
        result.total.totalRevenue += revenue;

        const avgCost = inventory[key].shares > 0 ? inventory[key].totalCost / inventory[key].shares : 0;
        const costOfSold = avgCost * t.shares;
        const profit = revenue - costOfSold;

        result[t.fundingSource].totalRealizedProfit += profit;
        result.total.totalRealizedProfit += profit;

        inventory[key].shares -= t.shares;
        inventory[key].totalCost -= costOfSold;
      }
    });

    return result;
  }, [transactions]);

  const handleBlurFamily = () => {
    if (familyFundingInput && /[+\-*/]/.test(familyFundingInput)) {
      const val = evaluateMath(familyFundingInput);
      setFamilyFundingInput(val.toString());
    }
  };

  const handleBlurSelf = () => {
    if (selfFundingInput && /[+\-*/]/.test(selfFundingInput)) {
      const val = evaluateMath(selfFundingInput);
      setSelfFundingInput(val.toString());
    }
  };

  const handleAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !name || !symbol || price === '' || shares === '') return;
    setError(null);

    const numShares = Number(shares);

    if (type === 'sell') {
      let currentShares = 0;
      transactions.forEach(t => {
        if (t.symbol === symbol && t.fundingSource === fundingSource) {
          if (t.type === 'buy') currentShares += t.shares;
          if (t.type === 'sell') currentShares -= t.shares;
        }
      });

      if (numShares > currentShares) {
        setError(`庫存不足！目前「${fundingSource === 'family' ? '家人提供' : '自己提供'}」的 ${symbol} 庫存僅有 ${currentShares} 股。`);
        return;
      }
    }

    const newTransaction: Transaction = {
      id: crypto.randomUUID(),
      type,
      date,
      name,
      symbol,
      price: Number(price),
      shares: numShares,
      fundingSource,
    };

    setTransactions([...transactions, newTransaction]);
    
    // Reset form
    setDate('');
    setName('');
    setSymbol('');
    setPrice('');
    setShares('');
  };

  const handleDelete = (id: string) => {
    setTransactions(transactions.filter(t => t.id !== id));
  };

  const remainingFunds = {
    family: familyFunding - summary.family.totalCost + summary.family.totalRevenue,
    self: selfFunding - summary.self.totalCost + summary.self.totalRevenue,
    total: totalFunding - summary.total.totalCost + summary.total.totalRevenue
  };

  const handleExport = () => {
    const exportData = transactions.map(t => ({
      '日期': t.date,
      '類別': t.type === 'buy' ? '買入' : '賣出',
      '資金來源': t.fundingSource === 'family' ? '家人提供' : '自己提供',
      '股票名稱': t.name,
      '股票代號': t.symbol,
      '成交價': t.price,
      '股數': t.shares,
      '總金額': t.price * t.shares
    }));
    
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "交易明細");
    XLSX.writeFile(wb, "股票交易明細.xlsx");
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { raw: true, cellDates: true });
        
        const importedTransactions: Transaction[] = data.map((row: any) => {
          let dateStr = '';
          if (row['日期'] instanceof Date) {
            const d = row['日期'] as Date;
            dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          } else if (typeof row['日期'] === 'string') {
            dateStr = row['日期'];
            if (dateStr.includes('/')) {
              const parts = dateStr.split('/');
              if (parts.length === 3) {
                if (parts[0].length === 4) {
                  dateStr = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
                } else {
                  const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
                  dateStr = `${year}-${parts[0].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
                }
              }
            }
          }

          // Handle potential string numbers with commas
          const parseNumber = (val: any) => {
            if (typeof val === 'number') return val;
            if (typeof val === 'string') return Number(val.replace(/,/g, ''));
            return 0;
          };

          return {
            id: crypto.randomUUID(),
            date: dateStr,
            type: row['類別'] === '賣出' ? 'sell' : 'buy',
            fundingSource: row['資金來源'] === '家人提供' ? 'family' : 'self',
            name: row['股票名稱'] || '',
            symbol: String(row['股票代號'] || ''),
            price: parseNumber(row['成交價']),
            shares: parseNumber(row['股數']),
          };
        }).filter(t => t.date && t.name && t.symbol && t.price > 0 && t.shares > 0);

        if (importedTransactions.length > 0) {
          setTransactions(prev => [...prev, ...importedTransactions]);
        }
      } catch (err) {
        console.error("Failed to import", err);
        setError("匯入失敗，請確認 Excel 檔案格式是否正確。");
      }
      
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    reader.readAsBinaryString(file);
  };

  const filteredAndSortedTransactions = useMemo(() => {
    let filtered = transactions;
    if (filterSource !== 'all') {
      filtered = transactions.filter(t => t.fundingSource === filterSource);
    }
    return [...filtered].sort((a, b) => {
      const timeA = new Date(a.date).getTime();
      const timeB = new Date(b.date).getTime();
      return sortOrder === 'asc' ? timeA - timeB : timeB - timeA;
    });
  }, [transactions, sortOrder, filterSource]);

  const totalPages = Math.ceil(filteredAndSortedTransactions.length / ITEMS_PER_PAGE) || 1;

  const paginatedTransactions = useMemo(() => {
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredAndSortedTransactions.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredAndSortedTransactions, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterSource, sortOrder, transactions.length]);

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6 font-sans text-slate-900">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">股票紀錄工具</h1>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Funding Section */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 col-span-1 md:col-span-3">
            <h2 className="text-lg font-semibold mb-4">資金來源</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">家人提供</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                  <input 
                    type="text" 
                    value={familyFundingInput} 
                    onChange={e => setFamilyFundingInput(e.target.value)}
                    onBlur={handleBlurFamily}
                    className="w-full pl-8 pr-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="例如: 10000+5000"
                    data-testid="family-funding"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-600 mb-1">自己提供</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">$</span>
                  <input 
                    type="text" 
                    value={selfFundingInput} 
                    onChange={e => setSelfFundingInput(e.target.value)}
                    onBlur={handleBlurSelf}
                    className="w-full pl-8 pr-4 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                    placeholder="例如: 5000*2"
                    data-testid="self-funding"
                  />
                </div>
              </div>
              <div className="bg-indigo-50 rounded-lg p-4 flex flex-col justify-center">
                <span className="text-sm font-medium text-indigo-800">總資金</span>
                <span className="text-2xl font-bold text-indigo-900" data-testid="total-funding">
                  ${totalFunding.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Summary Section */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 col-span-1 md:col-span-3">
            <h2 className="text-lg font-semibold mb-4">投資總覽</h2>
            
            <div className="space-y-6">
              {/* Family Summary */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3 border-b pb-2">家人提供</h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-sm font-medium text-slate-500">總投入成本</span>
                    <div className="text-xl font-bold mt-1" data-testid="family-cost">${summary.family.totalCost.toLocaleString()}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-sm font-medium text-slate-500">總賣出收入</span>
                    <div className="text-xl font-bold mt-1" data-testid="family-revenue">${summary.family.totalRevenue.toLocaleString()}</div>
                  </div>
                  <div className={`p-4 rounded-xl border ${summary.family.totalRealizedProfit >= 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'}`}>
                    <span className={`text-sm font-medium ${summary.family.totalRealizedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>已實現損益</span>
                    <div className={`text-xl font-bold mt-1 flex items-center ${summary.family.totalRealizedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`} data-testid="family-profit">
                      {summary.family.totalRealizedProfit >= 0 ? <TrendingUp className="w-5 h-5 mr-1" /> : <TrendingDown className="w-5 h-5 mr-1" />}
                      ${Math.abs(summary.family.totalRealizedProfit).toLocaleString()}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-sm font-medium text-slate-500">剩餘可用資金</span>
                    <div className="text-xl font-bold mt-1" data-testid="family-remaining">${remainingFunds.family.toLocaleString()}</div>
                  </div>
                </div>
              </div>

              {/* Self Summary */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3 border-b pb-2">自己提供</h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-sm font-medium text-slate-500">總投入成本</span>
                    <div className="text-xl font-bold mt-1" data-testid="self-cost">${summary.self.totalCost.toLocaleString()}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-sm font-medium text-slate-500">總賣出收入</span>
                    <div className="text-xl font-bold mt-1" data-testid="self-revenue">${summary.self.totalRevenue.toLocaleString()}</div>
                  </div>
                  <div className={`p-4 rounded-xl border ${summary.self.totalRealizedProfit >= 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'}`}>
                    <span className={`text-sm font-medium ${summary.self.totalRealizedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>已實現損益</span>
                    <div className={`text-xl font-bold mt-1 flex items-center ${summary.self.totalRealizedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`} data-testid="self-profit">
                      {summary.self.totalRealizedProfit >= 0 ? <TrendingUp className="w-5 h-5 mr-1" /> : <TrendingDown className="w-5 h-5 mr-1" />}
                      ${Math.abs(summary.self.totalRealizedProfit).toLocaleString()}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <span className="text-sm font-medium text-slate-500">剩餘可用資金</span>
                    <div className="text-xl font-bold mt-1" data-testid="self-remaining">${remainingFunds.self.toLocaleString()}</div>
                  </div>
                </div>
              </div>

              {/* Total Summary */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-3 border-b pb-2">總計</h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
                    <span className="text-sm font-medium text-indigo-700">總投入成本</span>
                    <div className="text-xl font-bold mt-1 text-indigo-900" data-testid="total-cost">${summary.total.totalCost.toLocaleString()}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
                    <span className="text-sm font-medium text-indigo-700">總賣出收入</span>
                    <div className="text-xl font-bold mt-1 text-indigo-900" data-testid="total-revenue">${summary.total.totalRevenue.toLocaleString()}</div>
                  </div>
                  <div className={`p-4 rounded-xl border ${summary.total.totalRealizedProfit >= 0 ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'}`}>
                    <span className={`text-sm font-medium ${summary.total.totalRealizedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>總已實現損益</span>
                    <div className={`text-xl font-bold mt-1 flex items-center ${summary.total.totalRealizedProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`} data-testid="total-profit">
                      {summary.total.totalRealizedProfit >= 0 ? <TrendingUp className="w-5 h-5 mr-1" /> : <TrendingDown className="w-5 h-5 mr-1" />}
                      ${Math.abs(summary.total.totalRealizedProfit).toLocaleString()}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-100">
                    <span className="text-sm font-medium text-indigo-700">總剩餘可用資金</span>
                    <div className="text-xl font-bold mt-1 text-indigo-900" data-testid="remaining-funds">${remainingFunds.total.toLocaleString()}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Add Transaction Form */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 col-span-1 md:col-span-3">
            <h2 className="text-lg font-semibold mb-4">新增交易紀錄</h2>
            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
                {error}
              </div>
            )}
            <form onSubmit={handleAddTransaction} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-9 gap-4 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">交易類別</label>
                <select 
                  value={type} 
                  onChange={e => setType(e.target.value as 'buy' | 'sell')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 text-sm"
                  data-testid="input-type"
                >
                  <option value="buy">買入</option>
                  <option value="sell">賣出</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">資金來源</label>
                <select 
                  value={fundingSource} 
                  onChange={e => setFundingSource(e.target.value as 'family' | 'self')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 text-sm"
                  data-testid="input-funding-source"
                >
                  <option value="self">自己提供</option>
                  <option value="family">家人提供</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">買賣日期</label>
                <input type="date" required value={date} onChange={e => setDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 text-sm" data-testid="input-date" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">股票名稱</label>
                <input type="text" required placeholder="例如: 台積電" value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 text-sm" data-testid="input-name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">股票代號</label>
                <input type="text" required placeholder="例如: 2330" value={symbol} onChange={e => setSymbol(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 text-sm" data-testid="input-symbol" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">{type === 'buy' ? '買入價格' : '賣出價格'}</label>
                <input type="number" required min="0" step="0.01" placeholder="0.00" value={price} onChange={e => setPrice(e.target.value ? Number(e.target.value) : '')} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 text-sm" data-testid="input-price" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">{type === 'buy' ? '買入股數' : '賣出股數'}</label>
                <input type="number" required min="1" placeholder="0" value={shares} onChange={e => setShares(e.target.value ? Number(e.target.value) : '')} className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 text-sm" data-testid="input-shares" />
              </div>
              <div className="col-span-1 sm:col-span-2 lg:col-span-2 flex justify-end mt-2">
                <button type="submit" className="w-full flex items-center justify-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors text-sm font-medium" data-testid="submit-transaction">
                  <Plus className="w-4 h-4 mr-1" />
                  新增
                </button>
              </div>
            </form>
          </div>

          {/* Transaction List */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 col-span-1 md:col-span-3 overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <h2 className="text-lg font-semibold">交易明細</h2>
                <div className="flex bg-slate-100 p-1 rounded-lg">
                  {(['all', 'family', 'self'] as const).map(source => (
                    <button
                      key={source}
                      onClick={() => setFilterSource(source)}
                      className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${
                        filterSource === source
                          ? 'bg-white text-indigo-600 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {source === 'all' ? '全部' : source === 'family' ? '家人提供' : '自己提供'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <input 
                  type="file" 
                  accept=".xlsx, .xls" 
                  className="hidden" 
                  ref={fileInputRef} 
                  onChange={handleImport} 
                />
                <button 
                  onClick={() => fileInputRef.current?.click()} 
                  className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  <Upload className="w-4 h-4 mr-1.5" /> 匯入 Excel
                </button>
                <button 
                  onClick={handleExport} 
                  className="flex items-center px-3 py-1.5 text-sm font-medium text-slate-600 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                >
                  <Download className="w-4 h-4 mr-1.5" /> 匯出 Excel
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                    <th 
                      className="px-6 py-3 font-medium cursor-pointer hover:text-slate-700 select-none group"
                      onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                    >
                      <div className="flex items-center">
                        日期
                        <span className="ml-1 text-slate-400 group-hover:text-slate-600">
                          {sortOrder === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                        </span>
                      </div>
                    </th>
                    <th className="px-6 py-3 font-medium">類別</th>
                    <th className="px-6 py-3 font-medium">資金來源</th>
                    <th className="px-6 py-3 font-medium">股票名稱</th>
                    <th className="px-6 py-3 font-medium">股票代號</th>
                    <th className="px-6 py-3 font-medium text-right">成交價</th>
                    <th className="px-6 py-3 font-medium text-right">股數</th>
                    <th className="px-6 py-3 font-medium text-right">總金額</th>
                    <th className="px-6 py-3 font-medium text-center">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm" data-testid="transaction-list">
                  {paginatedTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-8 text-center text-slate-500">
                        尚無交易紀錄
                      </td>
                    </tr>
                  ) : (
                    paginatedTransactions.map(t => {
                      const totalAmount = t.price * t.shares;
                      return (
                        <tr key={t.id} className="hover:bg-slate-50 transition-colors" data-testid={`transaction-${t.id}`}>
                          <td className="px-6 py-4 whitespace-nowrap text-slate-600">{t.date}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${t.type === 'buy' ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                              {t.type === 'buy' ? '買入' : '賣出'}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-slate-600">
                            <span className={`px-2 py-1 rounded-full text-xs font-medium ${t.fundingSource === 'family' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                              {t.fundingSource === 'family' ? '家人提供' : '自己提供'}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap font-medium text-slate-900">{t.name}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-slate-600">{t.symbol}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">${t.price.toLocaleString()}</td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">{t.shares.toLocaleString()}</td>
                          <td className={`px-6 py-4 whitespace-nowrap text-right font-medium ${t.type === 'buy' ? 'text-red-600' : 'text-emerald-600'}`}>
                            {t.type === 'buy' ? '-' : '+'}${totalAmount.toLocaleString()}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-center">
                            <button onClick={() => handleDelete(t.id)} className="text-slate-400 hover:text-red-500 transition-colors" aria-label="刪除" data-testid={`delete-${t.id}`}>
                              <Trash2 className="w-4 h-4 mx-auto" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            
            {/* Pagination */}
            {totalPages > 1 && (
              <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="text-sm text-slate-500">
                  共 <span className="font-medium">{filteredAndSortedTransactions.length}</span> 筆，顯示第 <span className="font-medium">{(currentPage - 1) * ITEMS_PER_PAGE + 1}</span> 到 <span className="font-medium">{Math.min(currentPage * ITEMS_PER_PAGE, filteredAndSortedTransactions.length)}</span> 筆
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    aria-label="上一頁"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="flex items-center px-2 text-sm font-medium text-slate-600">
                    {currentPage} / {totalPages}
                  </div>
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    aria-label="下一頁"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
