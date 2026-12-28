export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      leave_requests: {
        Row: {
          id: string;
          user_id: string;
          type: string;
          start_date: string;
          end_date: string;
          reason: string;
          status: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: string;
          start_date: string;
          end_date: string;
          reason: string;
          status?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: string;
          start_date?: string;
          end_date?: string;
          reason?: string;
          status?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      attendance_records: {
        Row: {
          id: string;
          user_id: string;
          work_date: string;
          check_in: string;
          check_out: string | null;
          status: "Tepat Waktu" | "Terlambat";
          latitude: number | null;
          longitude: number | null;
          accuracy: number | null;
          auth_method: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          work_date: string;
          check_in: string;
          check_out?: string | null;
          status: "Tepat Waktu" | "Terlambat";
          latitude?: number | null;
          longitude?: number | null;
          accuracy?: number | null;
          auth_method?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          work_date?: string;
          check_in?: string;
          check_out?: string | null;
          status?: "Tepat Waktu" | "Terlambat";
          latitude?: number | null;
          longitude?: number | null;
          accuracy?: number | null;
          auth_method?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      accept_leave_request: {
        Args: {
          p_request_id: string;
        };
        Returns: boolean;
      };
      update_pending_leave_request: {
        Args: {
          p_request_id: string;
          p_type: string;
          p_start_date: string;
          p_end_date: string;
          p_reason: string;
        };
        Returns: boolean;
      };
      register_expo_push_token: {
        Args: {
          p_token: string;
          p_platform: string;
        };
        Returns: undefined;
      };
      unregister_expo_push_token: {
        Args: {
          p_token: string;
        };
        Returns: undefined;
      };
      clock_in_attendance: {
        Args: {
          p_latitude: number;
          p_longitude: number;
          p_accuracy: number | null;
          p_auth_method: string;
        };
        Returns: Database["public"]["Tables"]["attendance_records"]["Row"];
      };
      clock_out_attendance: {
        Args: {
          p_record_id: string;
        };
        Returns: Database["public"]["Tables"]["attendance_records"]["Row"];
      };
      get_registered_employees: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          full_name: string;
          division: string;
          role: string;
          email: string;
          access_role: string;
          created_at: string;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
