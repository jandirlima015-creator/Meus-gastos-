/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  TrendingUp, 
  TrendingDown, 
  Wallet, 
  Calendar, 
  Target, 
  PieChart as PieChartIcon,
  Trash2,
  CheckCircle2,
  Bell,
  ChevronRight,
  Filter,
  LogOut,
  User as UserIcon,
  Loader2
} from 'lucide-react';
import { format, parseISO, isAfter } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import { User } from 'firebase/auth';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  addDoc, 
  deleteDoc, 
  doc, 
  updateDoc,
  where,
  Timestamp
} from 'firebase/firestore';

import { Transaction, Goal, Reminder, Category, UserProfile } from './types';
import { cn, formatCurrency } from './lib/utils';
import { auth, db, signIn, signOut, subscribeToAuth, handleFirestoreError, OperationType } from './lib/firebase';

const CATEGORIES: { label: Category; type: 'income' | 'expense' }[] = [
  { label: 'Salário', type: 'income' },
  { label: 'Investimento', type: 'income' },
  { label: 'Alimentação', type: 'expense' },
  { label: 'Transporte', type: 'expense' },
  { label: 'Moradia', type: 'expense' },
  { label: 'Lazer', type: 'expense' },
  { label: 'Saúde', type: 'expense' },
  { label: 'Educação', type: 'expense' },
  { label: 'Outros', type: 'expense' },
];

const COLORS = ['#00FF66', '#ef4444', '#3b82f6', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4'];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  
  const [activeTab, setActiveTab] = useState<'dashboard' | 'transactions' | 'goals' | 'reminders'>('dashboard');
  const [showAddTransaction, setShowAddTransaction] = useState(false);

  // Auth Subscription
  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      setUser(user);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Data Subscriptions
  useEffect(() => {
    if (!user) {
      setTransactions([]);
      setGoals([]);
      setReminders([]);
      return;
    }

    const tQuery = query(collection(db, `users/${user.uid}/transactions`), orderBy('date', 'desc'));
    const unsubscribeTransactions = onSnapshot(tQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Transaction));
      setTransactions(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/transactions`));

    const gQuery = query(collection(db, `users/${user.uid}/goals`));
    const unsubscribeGoals = onSnapshot(gQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Goal));
      setGoals(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/goals`));

    const rQuery = query(collection(db, `users/${user.uid}/reminders`), orderBy('dueDate', 'asc'));
    const unsubscribeReminders = onSnapshot(rQuery, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Reminder));
      setReminders(data);
    }, (error) => handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/reminders`));

    return () => {
      unsubscribeTransactions();
      unsubscribeGoals();
      unsubscribeReminders();
    };
  }, [user]);

  // Stats
  const totals = useMemo(() => {
    const income = transactions
      .filter(t => t.type === 'income')
      .reduce((acc, curr) => acc + curr.amount, 0);
    const expenses = transactions
      .filter(t => t.type === 'expense')
      .reduce((acc, curr) => acc + curr.amount, 0);
    return { income, expenses, balance: income - expenses };
  }, [transactions]);

  const categoryData = useMemo(() => {
    const data: { name: string; value: number }[] = [];
    transactions
      .filter(t => t.type === 'expense')
      .forEach(t => {
        const existing = data.find(item => item.name === t.category);
        if (existing) {
          existing.value += t.amount;
        } else {
          data.push({ name: t.category, value: t.amount });
        }
      });
    return data;
  }, [transactions]);

  const monthlyHistory = useMemo(() => {
    // Last 6 months simplified
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const data = months.map((m, i) => {
      const monthTransactions = transactions.filter(t => new Date(t.date).getMonth() === i);
      const income = monthTransactions.filter(t => t.type === 'income').reduce((a, c) => a + c.amount, 0);
      const expense = monthTransactions.filter(t => t.type === 'expense').reduce((a, c) => a + c.amount, 0);
      return { name: m, Ganho: income, Gasto: expense };
    });
    return data;
  }, [transactions]);

  // Actions
  const handleAddTransaction = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    const categoryLabel = formData.get('category') as Category;
    const type = CATEGORIES.find(c => c.label === categoryLabel)?.type || 'expense';
    
    try {
      await addDoc(collection(db, `users/${user.uid}/transactions`), {
        userId: user.uid,
        description: formData.get('description') as string,
        amount: Number(formData.get('amount')),
        date: formData.get('date') as string,
        category: categoryLabel,
        type,
      });
      setShowAddTransaction(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/transactions`);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/transactions`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/transactions/${id}`);
    }
  };

  const handleAddGoal = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    try {
      await addDoc(collection(db, `users/${user.uid}/goals`), {
        userId: user.uid,
        title: formData.get('title') as string,
        targetAmount: Number(formData.get('targetAmount')),
        currentAmount: 0,
        deadline: formData.get('deadline') as string,
      });
      e.currentTarget.reset();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/goals`);
    }
  };

  const handleAddReminder = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user) return;
    const formData = new FormData(e.currentTarget);
    try {
      await addDoc(collection(db, `users/${user.uid}/reminders`), {
        userId: user.uid,
        title: formData.get('title') as string,
        amount: Number(formData.get('amount')),
        dueDate: formData.get('dueDate') as string,
        isPaid: false,
      });
      e.currentTarget.reset();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}/reminders`);
    }
  };

  const handleToggleReminder = async (id: string) => {
    if (!user) return;
    const reminder = reminders.find(r => r.id === id);
    if (!reminder) return;
    try {
      await updateDoc(doc(db, `users/${user.uid}/reminders`, id), {
        isPaid: !reminder.isPaid
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}/reminders/${id}`);
    }
  };

  const handleAddGoalProgress = async (id: string, amount: number) => {
    if (!user) return;
    const goal = goals.find(g => g.id === id);
    if (!goal) return;
    try {
      await updateDoc(doc(db, `users/${user.uid}/goals`, id), {
        currentAmount: goal.currentAmount + amount
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}/goals/${id}`);
    }
  };

  const handleDeleteGoal = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/goals`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/goals/${id}`);
    }
  };

  const handleDeleteReminder = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/reminders`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/reminders/${id}`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-accent-green animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center p-6 bg-grid-white/[0.02]">
        <div className="w-full max-w-md space-y-12 text-center">
          <div className="space-y-4">
            <div className="w-20 h-20 bg-white mx-auto flex items-center justify-center text-black mb-8 rotate-12">
              <Wallet size={40} />
            </div>
            <h1 className="huge-text !text-6xl italic">FINANZ.CORE</h1>
            <p className="text-micro opacity-40">Sistema de Arquitetura Financeira Profissional</p>
          </div>
          
          <button 
            onClick={signIn}
            className="w-full bg-white text-black py-6 font-black tracking-widest uppercase hover:bg-accent-green transition-all shadow-[12px_12px_0_0_rgba(255,255,255,0.05)] hover:shadow-none translate-x-[-6px] translate-y-[-6px]"
          >
            Acessar com Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#0A0A0A] text-white">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-[#0A0A0A] border-r border-[#222] flex flex-col p-6 sticky top-0 h-auto md:h-screen z-20">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-8 h-8 bg-white rounded-none flex items-center justify-center text-black">
            <Wallet size={18} />
          </div>
          <h1 className="text-lg font-black tracking-tighter uppercase">Finanz.Core</h1>
        </div>

        <nav className="space-y-1 flex-1">
          <SidebarItem 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')}
            icon={<TrendingUp size={18} />}
            label="DASHBOARD"
          />
          <SidebarItem 
            active={activeTab === 'transactions'} 
            onClick={() => setActiveTab('transactions')}
            icon={<Filter size={18} />}
            label="TRANSAÇÕES"
          />
          <SidebarItem 
            active={activeTab === 'goals'} 
            onClick={() => setActiveTab('goals')}
            icon={<Target size={18} />}
            label="METAS"
          />
          <SidebarItem 
            active={activeTab === 'reminders'} 
            onClick={() => setActiveTab('reminders')}
            icon={<Bell size={18} />}
            label="LEMBRETES"
          />
        </nav>

        <div className="mt-auto pt-6 border-t border-[#222]">
          <p className="text-micro mb-4">Usuário</p>
          <div className="flex items-center justify-between group cursor-pointer">
            <div className="flex items-center gap-3">
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || ''} className="w-8 h-8 bg-zinc-800 transition-colors group-hover:bg-accent-green" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-8 h-8 bg-zinc-800 transition-colors group-hover:bg-accent-green flex items-center justify-center">
                  <UserIcon size={14} className="text-zinc-500" />
                </div>
              )}
              <span className="text-xs font-bold tracking-tight opacity-70 group-hover:opacity-100 transition-opacity uppercase truncate max-w-[100px]">
                {user.displayName?.split(' ')[0] || 'Perfil'}
              </span>
            </div>
            <button 
              onClick={(e) => { e.stopPropagation(); signOut(); }}
              className="p-2 text-zinc-600 hover:text-white transition-colors"
              title="Sair"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto pb-24 md:pb-0">
        <header className="flex justify-between items-center p-6 md:p-10 border-b border-[#222]">
          <div>
            <p className="text-micro mb-1">
              {new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <h2 className="text-2xl font-black tracking-tighter uppercase italic">
              {activeTab === 'dashboard' && 'Visão Geral'}
              {activeTab === 'transactions' && 'Histórico'}
              {activeTab === 'goals' && 'Objetivos'}
              {activeTab === 'reminders' && 'Agenda'}
            </h2>
          </div>
          
          <button 
            onClick={() => setShowAddTransaction(true)}
            className="flex items-center gap-2 bg-white text-black px-6 py-3 font-black text-xs tracking-widest uppercase hover:bg-accent-green transition-colors"
          >
            <Plus size={16} />
            Lançar
          </button>
        </header>

        <div className="p-6 md:p-10">
          {activeTab === 'dashboard' && (
            <div className="space-y-12">
              {/* Massive Balance Section */}
              <section className="mb-12">
                <p className="text-micro mb-4">Saldo Disponível</p>
                <h1 className="huge-text">
                  {formatCurrency(totals.balance).split(',')[0]},<span className="opacity-30 text-[0.6em]">{formatCurrency(totals.balance).split(',')[1]}</span>
                </h1>
              </section>

              {/* Summary Cards Simplified for Theme */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-[#222] border border-[#222]">
                <SummaryCard 
                  title="Entradas Totais" 
                  amount={totals.income} 
                  icon={<TrendingUp className="accent-green" size={24} />}
                />
                <SummaryCard 
                  title="Saídas Totais" 
                  amount={totals.expenses} 
                  icon={<TrendingDown className="text-red-500" size={24} />}
                />
              </div>

              {/* Charts Row - High Contrast */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
                <section className="space-y-6">
                  <SectionHeader title="Performance" action={() => setActiveTab('transactions')} />
                  <div className="h-[300px] border border-[#222] p-8 bg-zinc-950/50">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthlyHistory}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#222" />
                        <XAxis 
                          dataKey="name" 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#666', fontSize: 10, fontWeight: 700 }}
                        />
                        <YAxis 
                          axisLine={false} 
                          tickLine={false} 
                          tick={{ fill: '#666', fontSize: 10, fontWeight: 700 }}
                          tickFormatter={(v) => `R$${v}`} 
                        />
                        <Tooltip 
                          cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                          contentStyle={{ 
                            backgroundColor: '#000', 
                            border: '1px solid #222', 
                            borderRadius: '0',
                            fontSize: '12px'
                          }}
                        />
                        <Bar dataKey="Ganho" fill="#00FF66" radius={[0, 0, 0, 0]} />
                        <Bar dataKey="Gasto" fill="#ef4444" radius={[0, 0, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="space-y-6">
                  <SectionHeader title="Distribuição" action={() => setActiveTab('transactions')} />
                  <div className="h-[300px] border border-[#222] p-8 bg-zinc-950/50 flex items-center justify-center">
                    {categoryData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categoryData}
                            innerRadius={70}
                            outerRadius={100}
                            paddingAngle={2}
                            dataKey="value"
                            stroke="none"
                          >
                            {categoryData.map((_, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <p className="text-micro">Nenhum gasto registrado</p>
                    )}
                  </div>
                </section>
              </div>

              {/* Bottom Row */}
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-12">
                 <div className="lg:col-span-3 space-y-6">
                    <SectionHeader title="Transações" action={() => setActiveTab('transactions')} />
                    <div className="border border-[#222] divide-y divide-[#1a1a1a]">
                      {transactions.slice(0, 5).map((t) => (
                        <TransactionRow key={t.id} transaction={t} onDelete={handleDeleteTransaction} />
                      ))}
                      {transactions.length === 0 && (
                         <div className="p-12 text-center text-micro opacity-40 italic">Aguardando movimentações...</div>
                      )}
                    </div>
                 </div>

                 <div className="lg:col-span-2 space-y-6">
                  <SectionHeader title="Pendências" action={() => setActiveTab('reminders')} />
                  <div className="space-y-px bg-[#222] border border-[#222]">
                    {reminders.filter(r => !r.isPaid).slice(0, 4).map(r => (
                      <ReminderMiniCard key={r.id} reminder={r} onToggle={() => handleToggleReminder(r.id)} />
                    ))}
                    {reminders.filter(r => !r.isPaid).length === 0 && (
                      <div className="p-12 bg-black text-center text-micro opacity-30 italic">
                        Sem contas vencendo.
                      </div>
                    )}
                  </div>
                 </div>
              </div>
            </div>
          )}

          {/* Transactions Tab */}
          {activeTab === 'transactions' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6 max-w-4xl">
              <div className="border border-[#222] bg-black">
                <div className="p-6 border-b border-[#222] flex justify-between items-center">
                  <span className="text-micro">Histórico Completo</span>
                  <span className="text-xs font-bold tracking-tight bg-zinc-900 px-2 py-1 uppercase">{transactions.length} itens</span>
                </div>
                <div className="divide-y divide-[#1a1a1a]">
                  {transactions.map(t => (
                    <TransactionRow key={t.id} transaction={t} onDelete={handleDeleteTransaction} />
                  ))}
                </div>
                {transactions.length === 0 && (
                  <div className="flex flex-col items-center justify-center p-32 text-zinc-600">
                    <p className="text-micro">Nenhuma movimentação</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* Goals Tab */}
          {activeTab === 'goals' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-1 lg:grid-cols-3 gap-px bg-[#222] border border-[#222]">
              {/* Add Goal Card */}
              <div className="bg-black p-10 flex flex-col justify-center">
                <form onSubmit={handleAddGoal} className="space-y-6">
                  <h3 className="text-xl font-black italic tracking-tighter uppercase mb-6">Nova Meta</h3>
                  <div className="space-y-4">
                    <input 
                      name="title" 
                      placeholder="Descrição" 
                      required 
                      className="w-full bg-zinc-900/50 border-b-2 border-zinc-800 p-4 outline-none focus:border-accent-green transition-colors font-bold text-sm"
                    />
                    <input 
                      name="targetAmount" 
                      type="number" 
                      placeholder="Objetivo (R$)" 
                      required 
                      className="w-full bg-zinc-900/50 border-b-2 border-zinc-800 p-4 outline-none focus:border-accent-green transition-colors font-bold text-sm"
                    />
                    <input 
                      name="deadline" 
                      type="date" 
                      required 
                      className="w-full bg-zinc-900/50 border-b-2 border-zinc-800 p-4 outline-none focus:border-accent-green transition-colors font-bold text-sm uppercase"
                    />
                  </div>
                  <button 
                    type="submit"
                    className="w-full bg-accent-green text-black py-4 font-black tracking-widest uppercase hover:bg-white transition-colors mt-6"
                  >
                    Confirmar
                  </button>
                </form>
              </div>

              {/* List Goals */}
              {goals.map(goal => (
                <GoalCard 
                  key={goal.id} 
                  goal={goal} 
                  onDelete={handleDeleteGoal} 
                  onAddProgress={handleAddGoalProgress}
                />
              ))}
            </motion.div>
          )}

          {/* Reminders Tab */}
          {activeTab === 'reminders' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                <div className="lg:col-span-4 space-y-8">
                  <h3 className="text-xl font-black italic tracking-tighter uppercase">Adicionar Lembrete</h3>
                  <form onSubmit={handleAddReminder} className="space-y-6">
                    <div>
                      <label className="text-micro block mb-2">Descrição</label>
                      <input name="title" required className="w-full bg-zinc-950 border-2 border-zinc-900 p-4 outline-none focus:border-accent-green font-bold" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-micro block mb-2">Valor (R$)</label>
                        <input name="amount" type="number" required className="w-full bg-zinc-950 border-2 border-zinc-900 p-4 outline-none focus:border-accent-green font-bold" />
                      </div>
                      <div>
                        <label className="text-micro block mb-2">Vencimento</label>
                        <input name="dueDate" type="date" required className="w-full bg-zinc-950 border-2 border-zinc-900 p-4 outline-none focus:border-accent-green font-bold uppercase" />
                      </div>
                    </div>
                    <button type="submit" className="w-full py-4 bg-white text-black font-black uppercase tracking-widest hover:bg-accent-green transition-colors">
                      Criar
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-8 space-y-4">
                  <p className="text-micro mb-6">Contas Pendentes</p>
                  <div className="space-y-px bg-[#222] border border-[#222]">
                    {reminders.filter(r => !r.isPaid).map(reminder => (
                      <ReminderCard 
                        key={reminder.id} 
                        reminder={reminder} 
                        onToggle={() => handleToggleReminder(reminder.id)} 
                        onDelete={handleDeleteReminder}
                      />
                    ))}
                    {reminders.filter(r => !r.isPaid).length === 0 && (
                       <div className="p-12 bg-black text-center text-micro opacity-30 italic">Excelente! Sem pendências.</div>
                    )}
                  </div>

                  <p className="text-micro mb-6 pt-10">Concluídos</p>
                  <div className="space-y-px bg-[#222] border border-[#222]">
                    {reminders.filter(r => r.isPaid).map(reminder => (
                      <ReminderCard 
                        key={reminder.id} 
                        reminder={reminder} 
                        onToggle={() => handleToggleReminder(reminder.id)} 
                        onDelete={handleDeleteReminder}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </main>

      {/* Add Transaction Modal - Bold Style */}
      <AnimatePresence>
        {showAddTransaction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              onClick={() => setShowAddTransaction(false)}
              className="absolute inset-0 bg-black/90 backdrop-blur-md"
            />
            <motion.div 
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              className="relative bg-[#0A0A0A] w-full max-w-xl border-4 border-white p-10 overflow-hidden"
            >
              <h3 className="text-3xl font-black italic tracking-tighter uppercase mb-10">Nova Transação</h3>
              
              <form onSubmit={handleAddTransaction} className="space-y-8">
                <div>
                  <label className="text-micro block mb-3">O que pretende lançar?</label>
                  <input name="description" required placeholder="EX: RENDIMENTOS" className="w-full bg-zinc-900 border-b-4 border-zinc-800 p-6 outline-none focus:border-accent-green transition-colors font-black text-xl uppercase placeholder:opacity-20" />
                </div>
                
                <div className="grid grid-cols-2 gap-8">
                  <div>
                    <label className="text-micro block mb-3">Valor Bruto (R$)</label>
                    <input name="amount" type="number" required placeholder="0,00" className="w-full bg-zinc-900 border-b-4 border-zinc-800 p-6 outline-none focus:border-accent-green transition-colors font-black text-xl placeholder:opacity-20" />
                  </div>
                  <div>
                    <label className="text-micro block mb-3">Data do Registro</label>
                    <input name="date" type="date" required className="w-full bg-zinc-900 border-b-4 border-zinc-800 p-6 outline-none focus:border-accent-green transition-colors font-black text-xl uppercase" />
                  </div>
                </div>

                <div>
                  <label className="text-micro block mb-3">Categoria Operacional</label>
                  <select name="category" required className="w-full bg-zinc-900 border-b-4 border-zinc-800 p-6 outline-none focus:border-accent-green transition-colors font-black text-xl uppercase appearance-none">
                    {CATEGORIES.map(cat => (
                      <option key={cat.label} value={cat.label}>{cat.label.toUpperCase()}</option>
                    ))}
                  </select>
                </div>

                <div className="pt-6 flex gap-4">
                  <button 
                    type="button" 
                    onClick={() => setShowAddTransaction(false)}
                    className="flex-1 py-5 border-2 border-white font-black tracking-widest uppercase hover:bg-white hover:text-black transition-all"
                  >
                    Voltar
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-5 bg-accent-green text-black font-black tracking-widest uppercase hover:bg-white transition-all shadow-[8px_8px_0_0_rgba(255,255,255,0.1)] hover:shadow-none"
                  >
                    Confirmar
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Floating Action (Mobile only) */}
      <button 
        onClick={() => setShowAddTransaction(true)}
        className="md:hidden fixed bottom-6 right-6 w-16 h-16 bg-white text-black font-black rounded-none flex items-center justify-center shadow-2xl z-30 transform hover:scale-110 active:scale-95 transition-transform"
      >
        <Plus size={32} />
      </button>
    </div>
  );
}

// Subcomponents
interface SidebarItemProps {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}

const SidebarItem: React.FC<SidebarItemProps> = ({ active, icon, label, onClick }) => {
  return (
    <button 
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3 transition-all duration-200 font-black italic tracking-widest text-[10px]",
        active ? "bg-zinc-900 accent-green" : "text-zinc-600 hover:text-zinc-300"
      )}
    >
      {icon}
      {label}
    </button>
  );
}

interface SummaryCardProps {
  title: string;
  amount: number;
  icon: React.ReactNode;
  color?: string;
  trend?: 'up' | 'down';
}

const SummaryCard: React.FC<SummaryCardProps> = ({ title, amount, icon }) => {
  return (
    <div className="bg-black p-8 relative overflow-hidden group">
      <div className="flex justify-between items-start mb-6">
        <div className="opacity-50 transition-opacity group-hover:opacity-100">
          {icon}
        </div>
      </div>
      <p className="text-micro mb-1">{title}</p>
      <h3 className="text-3xl font-black italic tracking-tighter">{formatCurrency(amount)}</h3>
    </div>
  );
}

interface SectionHeaderProps {
  title: string;
  action: () => void;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({ title, action }) => {
  return (
    <div className="flex items-center justify-between border-b border-[#222] pb-2">
      <h3 className="text-xs font-black tracking-widest uppercase italic">{title}</h3>
      <button onClick={action} className="text-[10px] font-black text-white/40 uppercase tracking-widest flex items-center gap-1 hover:text-accent-green transition-colors">
        Full <ChevronRight size={10} />
      </button>
    </div>
  );
}

interface TransactionRowProps {
  transaction: Transaction;
  onDelete: (id: string) => void;
}

const TransactionRow: React.FC<TransactionRowProps> = ({ transaction, onDelete }) => {
  return (
    <div className="group grid grid-cols-12 gap-4 items-center p-6 hover:bg-zinc-950 transition-colors">
      <div className="col-span-8 flex items-center gap-4">
        <div className={cn(
          "w-1 h-8",
          transaction.type === 'income' ? "bg-accent-green" : "bg-red-500"
        )} />
        <div>
          <h4 className="font-bold text-sm tracking-tight uppercase">{transaction.description}</h4>
          <div className="flex items-center gap-4 mt-1">
            <span className="text-micro">{transaction.category}</span>
            <span className="text-micro font-mono">{format(parseISO(transaction.date), 'dd.MM.yy')}</span>
          </div>
        </div>
      </div>
      <div className="col-span-4 flex items-center justify-end gap-6 text-right">
        <span className={cn(
          "font-black font-mono text-base tracking-tighter",
          transaction.type === 'income' ? "accent-green" : "text-white"
        )}>
          {transaction.type === 'income' ? '+' : '-'}{formatCurrency(transaction.amount)}
        </span>
        <button 
          onClick={() => onDelete(transaction.id)}
          className="opacity-0 group-hover:opacity-100 p-2 text-zinc-800 hover:text-red-500 transition"
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}

interface GoalCardProps {
  goal: Goal;
  onDelete: (id: string) => void;
  onAddProgress: (id: string, amount: number) => void;
}

const GoalCard: React.FC<GoalCardProps> = ({ goal, onDelete, onAddProgress }) => {
  const percentage = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
  const isExpired = isAfter(new Date(), parseISO(goal.deadline)) && percentage < 100;

  return (
    <div className="bg-black p-10 relative border-l border-[#222]">
       <button 
        onClick={() => onDelete(goal.id)}
        className="absolute top-6 right-6 text-zinc-800 hover:text-red-500 p-2"
      >
        <Trash2 size={18} />
      </button>
      
      <div className="mb-10">
        <p className="text-micro mb-2">Meta Estratégica</p>
        <h3 className="text-3xl font-black italic tracking-tighter uppercase leading-none">{goal.title}</h3>
      </div>

      <div className="space-y-4">
        <div className="flex justify-between items-end border-b border-[#222] pb-2 font-black italic">
          <span className="text-[10px] tracking-widest text-zinc-500 uppercase">Status</span>
          <span className="text-4xl accent-green">{Math.round(percentage)}%</span>
        </div>
        
        <div className="w-full h-8 bg-zinc-900 p-1">
          <motion.div 
            initial={{ width: 0 }}
            animate={{ width: `${percentage}%` }}
            className="h-full bg-accent-green"
          />
        </div>

        <div className="grid grid-cols-2 gap-px bg-[#222] pt-4">
          <div className="bg-black py-4">
            <p className="text-micro opacity-40 mb-1">Acumulado</p>
            <p className="text-lg font-black tracking-tighter">{formatCurrency(goal.currentAmount)}</p>
          </div>
          <div className="bg-black py-4 pl-4">
            <p className="text-micro opacity-40 mb-1">Target</p>
            <p className="text-lg font-black tracking-tighter opacity-40 italic">{formatCurrency(goal.targetAmount)}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between mt-10">
        <div className="flex items-center gap-2 text-zinc-500">
          <Calendar size={14} />
          <span className={cn("text-xs font-bold italic tracking-tight", isExpired && "text-red-500")}>
            {format(parseISO(goal.deadline), 'dd.MM.yyyy')}
          </span>
        </div>
        <button 
          onClick={() => {
            const amountStr = prompt('Quanto deseja aportar?');
            if (amountStr) {
               const amount = Number(amountStr);
               if (!isNaN(amount)) onAddProgress(goal.id, amount);
            }
          }}
          className="bg-white text-black px-4 py-2 font-black text-[10px] tracking-widest uppercase hover:bg-accent-green transition"
        >
          Aportar
        </button>
      </div>
    </div>
  );
}

interface ReminderCardProps {
  reminder: Reminder;
  onToggle: () => void;
  onDelete: (id: string) => void;
}

const ReminderCard: React.FC<ReminderCardProps> = ({ reminder, onToggle, onDelete }) => {
  return (
    <div className={cn(
      "group flex items-center justify-between p-8 transition-all",
      reminder.isPaid 
        ? "bg-zinc-950 opacity-30" 
        : "bg-black"
    )}>
      <div className="flex items-center gap-8">
        <button 
          onClick={onToggle}
          className={cn(
            "w-6 h-6 border-2 transition-all",
            reminder.isPaid 
              ? "bg-accent-green border-accent-green text-black" 
              : "border-zinc-800 text-transparent hover:border-accent-green"
          )}
        >
          <CheckCircle2 size={14} />
        </button>
        <div>
          <h4 className={cn("font-black tracking-tight text-xl italic uppercase", reminder.isPaid ? "line-through" : "")}>
            {reminder.title}
          </h4>
          <div className="flex items-center gap-4 mt-1 text-micro">
            <span className="flex items-center gap-1"><Calendar size={10} /> {format(parseISO(reminder.dueDate), 'dd / MM')}</span>
            <span>•</span>
            <span className="font-black italic tracking-widest">{formatCurrency(reminder.amount)}</span>
          </div>
        </div>
      </div>
      
      <button 
        onClick={() => onDelete(reminder.id)}
        className="opacity-0 group-hover:opacity-100 p-3 text-zinc-900 hover:text-white transition"
      >
        <Trash2 size={20} />
      </button>
    </div>
  );
}

interface ReminderMiniCardProps {
  reminder: Reminder;
  onToggle: () => void;
}

const ReminderMiniCard: React.FC<ReminderMiniCardProps> = ({ reminder, onToggle }) => {
  const isClose = isAfter(parseISO(reminder.dueDate), new Date());
  return (
    <div onClick={onToggle} className="cursor-pointer bg-black p-6 flex items-center justify-between hover:bg-zinc-950 transition-all group">
      <div className="flex gap-4 items-center">
        <div className={cn("w-1 h-6", !reminder.isPaid ? "bg-red-600 shadow-[0_0_8px_rgba(239,68,68,0.5)]" : "bg-emerald-500")} />
        <div>
          <h5 className="text-xs font-black tracking-tight uppercase truncate max-w-[140px] italic">{reminder.title}</h5>
          <p className="text-micro mt-0.5">{format(parseISO(reminder.dueDate), 'dd.MM')}</p>
        </div>
      </div>
      <span className="font-mono text-sm font-black accent-green tracking-tighter">
        {formatCurrency(reminder.amount)}
      </span>
    </div>
  );
}
