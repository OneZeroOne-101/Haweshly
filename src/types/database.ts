/**
 * Minimal Database types for Haweshly + Supabase typed client.
 * Regenerate from your project when schema grows: `supabase gen types typescript`
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          current_balance: string;
          monthly_salary: string | null;
          username: string | null;
          member_id: string | null;
          savings_cycle_start?: string;
          avatar_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name?: string | null;
          current_balance?: string;
          monthly_salary?: string | null;
          username?: string | null;
          member_id?: string | null;
          savings_cycle_start?: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string | null;
          current_balance?: string;
          monthly_salary?: string | null;
          username?: string | null;
          member_id?: string | null;
          savings_cycle_start?: string;
          avatar_url?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_savings: {
        Row: {
          user_id: string;
          saved_on: string;
          amount_jod: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          saved_on: string;
          amount_jod: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          saved_on?: string;
          amount_jod?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      daily_spend_logs: {
        Row: {
          id: string;
          user_id: string;
          logged_on: string;
          item_description: string;
          amount_jod: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          logged_on: string;
          item_description: string;
          amount_jod: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          logged_on?: string;
          item_description?: string;
          amount_jod?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          amount: string;
          category: string;
          occurred_at: string;
          description: string | null;
          merchant: string | null;
          currency: string;
          raw_text: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          amount: string;
          category: string;
          occurred_at?: string;
          description?: string | null;
          merchant?: string | null;
          currency?: string;
          raw_text?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          amount?: string;
          category?: string;
          occurred_at?: string;
          description?: string | null;
          merchant?: string | null;
          currency?: string;
          raw_text?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      ensure_avatars_bucket: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      resolve_login_identifier: {
        Args: { identifier: string };
        Returns: string;
      };
      signup_identifiers_available: {
        Args: { p_username: string; p_member_id: string };
        Returns: boolean;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
