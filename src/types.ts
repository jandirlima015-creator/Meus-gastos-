export type Category = 
  | 'Alimentação' 
  | 'Transporte' 
  | 'Moradia' 
  | 'Lazer' 
  | 'Saúde' 
  | 'Educação' 
  | 'Outros' 
  | 'Salário' 
  | 'Investimento';

export interface Transaction {
  id: string;
  userId: string;
  description: string;
  amount: number;
  date: string;
  category: Category;
  type: 'income' | 'expense';
}

export interface Goal {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string;
}

export interface Reminder {
  id: string;
  userId: string;
  title: string;
  dueDate: string;
  amount: number;
  isPaid: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
  createdAt: any;
}
