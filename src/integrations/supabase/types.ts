export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          client_timestamp: string | null
          created_at: string
          id: string
          metadata: Json | null
          page: string | null
          target: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          client_timestamp?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          page?: string | null
          target?: string | null
          user_id: string
        }
        Update: {
          action?: string
          client_timestamp?: string | null
          created_at?: string
          id?: string
          metadata?: Json | null
          page?: string | null
          target?: string | null
          user_id?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          changed_at: string | null
          changed_by: string | null
          id: string
          new_data: Json | null
          old_data: Json | null
          record_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string | null
          changed_by?: string | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string | null
          changed_by?: string | null
          id?: string
          new_data?: Json | null
          old_data?: Json | null
          record_id?: string
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      client_portal_access_requests: {
        Row: {
          created_at: string
          id: string
          location_id: string
          note: string | null
          portal_user_id: string
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          note?: string | null
          portal_user_id: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          note?: string | null
          portal_user_id?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_portal_access_requests_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_portal_access_requests_portal_user_id_fkey"
            columns: ["portal_user_id"]
            isOneToOne: false
            referencedRelation: "client_portal_users"
            referencedColumns: ["id"]
          },
        ]
      }
      client_portal_location_access: {
        Row: {
          granted_at: string
          granted_by: string | null
          id: string
          location_id: string
          portal_user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          location_id: string
          portal_user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          id?: string
          location_id?: string
          portal_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_portal_location_access_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_portal_location_access_portal_user_id_fkey"
            columns: ["portal_user_id"]
            isOneToOne: false
            referencedRelation: "client_portal_users"
            referencedColumns: ["id"]
          },
        ]
      }
      client_portal_users: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          auth_user_id: string
          company_name: string | null
          created_at: string
          denial_note: string | null
          disabled_reason: string | null
          display_name: string | null
          email: string
          first_name: string | null
          id: string
          is_active: boolean
          last_active_at: string | null
          last_login_at: string | null
          last_name: string | null
          onboarding_completed: boolean
          updated_at: string
          work_location: string | null
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          auth_user_id: string
          company_name?: string | null
          created_at?: string
          denial_note?: string | null
          disabled_reason?: string | null
          display_name?: string | null
          email: string
          first_name?: string | null
          id?: string
          is_active?: boolean
          last_active_at?: string | null
          last_login_at?: string | null
          last_name?: string | null
          onboarding_completed?: boolean
          updated_at?: string
          work_location?: string | null
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          auth_user_id?: string
          company_name?: string | null
          created_at?: string
          denial_note?: string | null
          disabled_reason?: string | null
          display_name?: string | null
          email?: string
          first_name?: string | null
          id?: string
          is_active?: boolean
          last_active_at?: string | null
          last_login_at?: string | null
          last_name?: string | null
          onboarding_completed?: boolean
          updated_at?: string
          work_location?: string | null
        }
        Relationships: []
      }
      clients: {
        Row: {
          billing_address: string | null
          business_type: string
          contact_email: string | null
          contact_name: string | null
          created_at: string
          default_class: string | null
          default_terms: string | null
          id: string
          is_active: boolean
          is_taxable: boolean | null
          is_test: boolean
          name: string
          parent_company: string | null
          tax_jurisdiction: string | null
          tax_rate: number | null
        }
        ComputedFields: never
        Insert: {
          billing_address?: string | null
          business_type?: string
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          default_class?: string | null
          default_terms?: string | null
          id?: string
          is_active?: boolean
          is_taxable?: boolean | null
          is_test?: boolean
          name: string
          parent_company?: string | null
          tax_jurisdiction?: string | null
          tax_rate?: number | null
        }
        Update: {
          billing_address?: string | null
          business_type?: string
          contact_email?: string | null
          contact_name?: string | null
          created_at?: string
          default_class?: string | null
          default_terms?: string | null
          id?: string
          is_active?: boolean
          is_taxable?: boolean | null
          is_test?: boolean
          name?: string
          parent_company?: string | null
          tax_jurisdiction?: string | null
          tax_rate?: number | null
        }
        Relationships: []
      }
      dealership_location_requests: {
        Row: {
          address: string | null
          city: string | null
          created_at: string
          created_client_id: string | null
          created_location_id: string | null
          id: string
          matched_client_id: string | null
          notes: string | null
          proposed_client_name: string
          proposed_location_name: string
          requested_by: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          state: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          created_at?: string
          created_client_id?: string | null
          created_location_id?: string | null
          id?: string
          matched_client_id?: string | null
          notes?: string | null
          proposed_client_name: string
          proposed_location_name: string
          requested_by: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          state?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          city?: string | null
          created_at?: string
          created_client_id?: string | null
          created_location_id?: string | null
          id?: string
          matched_client_id?: string | null
          notes?: string | null
          proposed_client_name?: string
          proposed_location_name?: string
          requested_by?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          state?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealership_location_requests_created_client_id_fkey"
            columns: ["created_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_location_requests_created_location_id_fkey"
            columns: ["created_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_location_requests_matched_client_id_fkey"
            columns: ["matched_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      dealership_rates: {
        Row: {
          client_id: string
          created_at: string
          created_by: string | null
          effective_date: string
          id: string
          is_active: boolean
          location_id: string | null
          notes: string | null
          rate_per_vehicle: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          created_by?: string | null
          effective_date?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          notes?: string | null
          rate_per_vehicle?: number
          updated_at?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          created_by?: string | null
          effective_date?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          notes?: string | null
          rate_per_vehicle?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealership_rates_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_rates_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      dealership_wash_batches: {
        Row: {
          client_id: string
          created_at: string
          employee_id: string
          id: string
          location_id: string
          notes: string | null
          rate_applied: number
          updated_at: string
          vehicle_count: number
          work_date: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          employee_id: string
          id?: string
          location_id: string
          notes?: string | null
          rate_applied: number
          updated_at?: string
          vehicle_count: number
          work_date?: string
        }
        Update: {
          client_id?: string
          created_at?: string
          employee_id?: string
          id?: string
          location_id?: string
          notes?: string | null
          rate_applied?: number
          updated_at?: string
          vehicle_count?: number
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealership_wash_batches_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_wash_batches_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_comments: {
        Row: {
          comment_text: string
          created_at: string
          employee_id: string
          id: string
          location_id: string | null
          recipient_id: string | null
          week_start_date: string
          work_log_ids: string[] | null
          work_submission_date: string | null
        }
        ComputedFields: never
        Insert: {
          comment_text: string
          created_at?: string
          employee_id: string
          id?: string
          location_id?: string | null
          recipient_id?: string | null
          week_start_date: string
          work_log_ids?: string[] | null
          work_submission_date?: string | null
        }
        Update: {
          comment_text?: string
          created_at?: string
          employee_id?: string
          id?: string
          location_id?: string | null
          recipient_id?: string | null
          week_start_date?: string
          work_log_ids?: string[] | null
          work_submission_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_comments_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_comments_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      error_report_replies: {
        Row: {
          body: string
          created_at: string
          id: string
          report_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          report_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          report_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "error_report_replies_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "error_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      error_reports: {
        Row: {
          admin_response: string | null
          created_at: string
          description: string
          id: string
          page_url: string | null
          reported_by: string
          responded_at: string | null
          responded_by: string | null
          screenshot_url: string | null
          status: string
          user_agent: string | null
          viewport: string | null
        }
        ComputedFields: never
        Insert: {
          admin_response?: string | null
          created_at?: string
          description: string
          id?: string
          page_url?: string | null
          reported_by: string
          responded_at?: string | null
          responded_by?: string | null
          screenshot_url?: string | null
          status?: string
          user_agent?: string | null
          viewport?: string | null
        }
        Update: {
          admin_response?: string | null
          created_at?: string
          description?: string
          id?: string
          page_url?: string | null
          reported_by?: string
          responded_at?: string | null
          responded_by?: string | null
          screenshot_url?: string | null
          status?: string
          user_agent?: string | null
          viewport?: string | null
        }
        Relationships: []
      }
      internal_account_activity: {
        Row: {
          last_active_at: string | null
          locked_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_active_at?: string | null
          locked_at?: string | null
          user_id: string
        }
        Update: {
          last_active_at?: string | null
          locked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "internal_account_activity_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "internal_account_activity_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          client_id: string
          created_at: string
          id: string
          is_active: boolean
          is_test: boolean
          latitude: number | null
          longitude: number | null
          name: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          client_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_test?: boolean
          latitude?: number | null
          longitude?: number | null
          name: string
        }
        Update: {
          address?: string | null
          client_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          is_test?: boolean
          latitude?: number | null
          longitude?: number | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      manager_approval_requests: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          manager_id: string
          reason: string | null
          request_type: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          wash_entry_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          manager_id: string
          reason?: string | null
          request_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          wash_entry_id: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          manager_id?: string
          reason?: string | null
          request_type?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          wash_entry_id?: string
        }
        Relationships: []
      }
      message_reads: {
        Row: {
          comment_id: string
          id: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          id?: string
          read_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          id?: string
          read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reads_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "employee_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      message_replies: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          reply_text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          reply_text: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          reply_text?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_replies_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "employee_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_replies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_replies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_employee_lines: {
        Row: {
          created_at: string
          department: string
          display_name: string
          effective_date: string
          employee_id: string | null
          end_date: string | null
          id: string
          is_active: boolean
          notes: string | null
          pay_code_id: string
          pay_type: string
          provider_employee_number: string | null
          rate: number
          sort_order: number
          task_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department: string
          display_name: string
          effective_date?: string
          employee_id?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          pay_code_id: string
          pay_type?: string
          provider_employee_number?: string | null
          rate?: number
          sort_order?: number
          task_label: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string
          display_name?: string
          effective_date?: string
          employee_id?: string | null
          end_date?: string | null
          id?: string
          is_active?: boolean
          notes?: string | null
          pay_code_id?: string
          pay_type?: string
          provider_employee_number?: string | null
          rate?: number
          sort_order?: number
          task_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_employee_lines_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_employee_lines_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_employee_lines_pay_code_id_fkey"
            columns: ["pay_code_id"]
            isOneToOne: false
            referencedRelation: "payroll_pay_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_hours_imports: {
        Row: {
          created_at: string
          department: string | null
          employee_id: string | null
          employee_line_id: string | null
          hours: number
          id: string
          imported_by: string | null
          ot_hours: number
          period_id: string
          provider_employee_number: string | null
          raw_name: string
          source_filename: string | null
          task_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          department?: string | null
          employee_id?: string | null
          employee_line_id?: string | null
          hours?: number
          id?: string
          imported_by?: string | null
          ot_hours?: number
          period_id: string
          provider_employee_number?: string | null
          raw_name: string
          source_filename?: string | null
          task_label?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          department?: string | null
          employee_id?: string | null
          employee_line_id?: string | null
          hours?: number
          id?: string
          imported_by?: string | null
          ot_hours?: number
          period_id?: string
          provider_employee_number?: string | null
          raw_name?: string
          source_filename?: string | null
          task_label?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_hours_imports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_hours_imports_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_hours_imports_employee_line_id_fkey"
            columns: ["employee_line_id"]
            isOneToOne: false
            referencedRelation: "payroll_employee_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_hours_imports_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "payroll_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_job_aliases: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          job_name: string
          job_name_normalized: string
          pay_code_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          job_name: string
          job_name_normalized: string
          pay_code_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          job_name?: string
          job_name_normalized?: string
          pay_code_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_job_aliases_pay_code_id_fkey"
            columns: ["pay_code_id"]
            isOneToOne: false
            referencedRelation: "payroll_pay_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_pay_codes: {
        Row: {
          code: string
          created_at: string
          default_pay_type: string
          department: string
          description: string | null
          id: string
          is_active: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          default_pay_type?: string
          department: string
          description?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          default_pay_type?: string
          department?: string
          description?: string | null
          id?: string
          is_active?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      payroll_periods: {
        Row: {
          check_date: string | null
          created_at: string
          created_by: string | null
          id: string
          locked_at: string | null
          locked_by: string | null
          period_end: string
          period_start: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          check_date?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          period_end: string
          period_start: string
          status?: string
          updated_at?: string
        }
        Update: {
          check_date?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          locked_at?: string | null
          locked_by?: string | null
          period_end?: string
          period_start?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      payroll_run_lines: {
        Row: {
          code: string
          created_at: string
          department: string
          display_name: string
          employee_id: string | null
          employee_line_id: string | null
          id: string
          notes: string | null
          ot_hours: number
          pay_type: string
          period_id: string
          provider_employee_number: string | null
          quantity: number
          rate: number
          sort_order: number
          task_label: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          department: string
          display_name: string
          employee_id?: string | null
          employee_line_id?: string | null
          id?: string
          notes?: string | null
          ot_hours?: number
          pay_type?: string
          period_id: string
          provider_employee_number?: string | null
          quantity?: number
          rate?: number
          sort_order?: number
          task_label: string
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          department?: string
          display_name?: string
          employee_id?: string | null
          employee_line_id?: string | null
          id?: string
          notes?: string | null
          ot_hours?: number
          pay_type?: string
          period_id?: string
          provider_employee_number?: string | null
          quantity?: number
          rate?: number
          sort_order?: number
          task_label?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_run_lines_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_run_lines_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_run_lines_employee_line_id_fkey"
            columns: ["employee_line_id"]
            isOneToOne: false
            referencedRelation: "payroll_employee_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_run_lines_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "payroll_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      payroll_work_type_map: {
        Row: {
          created_at: string
          id: string
          location_id: string | null
          pay_code_id: string
          task_label: string | null
          updated_at: string
          work_type_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_id?: string | null
          pay_code_id: string
          task_label?: string | null
          updated_at?: string
          work_type_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string | null
          pay_code_id?: string
          task_label?: string | null
          updated_at?: string
          work_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payroll_work_type_map_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_work_type_map_pay_code_id_fkey"
            columns: ["pay_code_id"]
            isOneToOne: false
            referencedRelation: "payroll_pay_codes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_work_type_map_work_type_id_fkey"
            columns: ["work_type_id"]
            isOneToOne: false
            referencedRelation: "work_types"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_configs: {
        Row: {
          client_id: string
          created_at: string
          frequency: string | null
          id: string
          is_active: boolean
          location_id: string
          needs_rate_review: boolean
          rate: number | null
          work_type_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          frequency?: string | null
          id?: string
          is_active?: boolean
          location_id: string
          needs_rate_review?: boolean
          rate?: number | null
          work_type_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          frequency?: string | null
          id?: string
          is_active?: boolean
          location_id?: string
          needs_rate_review?: boolean
          rate?: number | null
          work_type_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rate_configs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rate_configs_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rate_configs_work_type_id_fkey"
            columns: ["work_type_id"]
            isOneToOne: false
            referencedRelation: "work_types"
            referencedColumns: ["id"]
          },
        ]
      }
      report_templates: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_shared: boolean
          is_system_template: boolean
          last_used_at: string | null
          report_type: string
          template_name: string
          updated_at: string
          use_count: number
        }
        ComputedFields: never
        Insert: {
          config: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_shared?: boolean
          is_system_template?: boolean
          last_used_at?: string | null
          report_type: string
          template_name: string
          updated_at?: string
          use_count?: number
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_shared?: boolean
          is_system_template?: boolean
          last_used_at?: string | null
          report_type?: string
          template_name?: string
          updated_at?: string
          use_count?: number
        }
        Relationships: []
      }
      system_settings: {
        Row: {
          category: string | null
          data_type: string | null
          description: string | null
          id: string
          is_public: boolean | null
          setting_key: string
          setting_value: string
          updated_at: string | null
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          data_type?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          setting_key: string
          setting_value: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          category?: string | null
          data_type?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          setting_key?: string
          setting_value?: string
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "system_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings_audit: {
        Row: {
          change_reason: string | null
          changed_at: string | null
          changed_by: string | null
          id: string
          new_value: string
          old_value: string | null
          setting_key: string
        }
        ComputedFields: never
        Insert: {
          change_reason?: string | null
          changed_at?: string | null
          changed_by?: string | null
          id?: string
          new_value: string
          old_value?: string | null
          setting_key: string
        }
        Update: {
          change_reason?: string | null
          changed_at?: string | null
          changed_by?: string | null
          id?: string
          new_value?: string
          old_value?: string | null
          setting_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "system_settings_audit_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "system_settings_audit_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_line_items: {
        Row: {
          created_at: string
          description: string
          id: string
          position: number
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          position: number
          ticket_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          position?: number
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_line_items_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_replies: {
        Row: {
          body: string
          created_at: string
          id: string
          ticket_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          ticket_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          ticket_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_replies_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_views: {
        Row: {
          created_at: string
          id: string
          last_viewed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_viewed_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_viewed_at?: string
          user_id?: string
        }
        Relationships: []
      }
      tickets: {
        Row: {
          address: string | null
          client_id: string | null
          comments: string | null
          created_at: string
          employee_id: string | null
          id: string
          location_id: string | null
          photo_url: string | null
          status: string
          submitted_by: string
          ticket_number: string
          updated_at: string
          work_date: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          client_id?: string | null
          comments?: string | null
          created_at?: string
          employee_id?: string | null
          id?: string
          location_id?: string | null
          photo_url?: string | null
          status?: string
          submitted_by: string
          ticket_number?: string
          updated_at?: string
          work_date?: string | null
        }
        Update: {
          address?: string | null
          client_id?: string | null
          comments?: string | null
          created_at?: string
          employee_id?: string | null
          id?: string
          location_id?: string | null
          photo_url?: string | null
          status?: string
          submitted_by?: string
          ticket_number?: string
          updated_at?: string
          work_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_locations: {
        Row: {
          created_at: string
          id: string
          is_primary: boolean
          location_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_primary?: boolean
          location_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_primary?: boolean
          location_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      user_message_views: {
        Row: {
          created_at: string
          id: string
          last_viewed_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_viewed_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_viewed_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          account_locked_until: string | null
          assigned_clients: string[] | null
          available_days: string[] | null
          average_wash_time_minutes: number | null
          bio: string | null
          certification_expiry_dates: Json | null
          certifications: string[] | null
          client_access_level: string | null
          commission_percentage: number | null
          created_at: string
          credentials_shared_at: string | null
          date_of_birth: string | null
          default_shift: string | null
          email: string
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          employee_id: string
          failed_login_attempts: number | null
          hire_date: string | null
          id: string
          is_active: boolean
          last_login_at: string | null
          last_login_ip: string | null
          last_training_date: string | null
          location_id: string | null
          manager_id: string | null
          max_daily_washes: number | null
          must_change_password: boolean | null
          name: string
          notes: string | null
          on_vacation: boolean | null
          password_changed_at: string | null
          pay_rate: number | null
          pay_type: string | null
          performance_rating: number | null
          phone_number: string | null
          preferred_language: string | null
          profile_photo_url: string | null
          quality_score_average: number | null
          role: string
          tags: string[] | null
          termination_date: string | null
          total_revenue_generated: number | null
          total_washes_completed: number | null
          training_completed: string[] | null
          two_factor_enabled: boolean | null
          vacation_until: string | null
        }
        ComputedFields: never
        Insert: {
          account_locked_until?: string | null
          assigned_clients?: string[] | null
          available_days?: string[] | null
          average_wash_time_minutes?: number | null
          bio?: string | null
          certification_expiry_dates?: Json | null
          certifications?: string[] | null
          client_access_level?: string | null
          commission_percentage?: number | null
          created_at?: string
          credentials_shared_at?: string | null
          date_of_birth?: string | null
          default_shift?: string | null
          email: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          employee_id: string
          failed_login_attempts?: number | null
          hire_date?: string | null
          id: string
          is_active?: boolean
          last_login_at?: string | null
          last_login_ip?: string | null
          last_training_date?: string | null
          location_id?: string | null
          manager_id?: string | null
          max_daily_washes?: number | null
          must_change_password?: boolean | null
          name: string
          notes?: string | null
          on_vacation?: boolean | null
          password_changed_at?: string | null
          pay_rate?: number | null
          pay_type?: string | null
          performance_rating?: number | null
          phone_number?: string | null
          preferred_language?: string | null
          profile_photo_url?: string | null
          quality_score_average?: number | null
          role: string
          tags?: string[] | null
          termination_date?: string | null
          total_revenue_generated?: number | null
          total_washes_completed?: number | null
          training_completed?: string[] | null
          two_factor_enabled?: boolean | null
          vacation_until?: string | null
        }
        Update: {
          account_locked_until?: string | null
          assigned_clients?: string[] | null
          available_days?: string[] | null
          average_wash_time_minutes?: number | null
          bio?: string | null
          certification_expiry_dates?: Json | null
          certifications?: string[] | null
          client_access_level?: string | null
          commission_percentage?: number | null
          created_at?: string
          credentials_shared_at?: string | null
          date_of_birth?: string | null
          default_shift?: string | null
          email?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          employee_id?: string
          failed_login_attempts?: number | null
          hire_date?: string | null
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          last_login_ip?: string | null
          last_training_date?: string | null
          location_id?: string | null
          manager_id?: string | null
          max_daily_washes?: number | null
          must_change_password?: boolean | null
          name?: string
          notes?: string | null
          on_vacation?: boolean | null
          password_changed_at?: string | null
          pay_rate?: number | null
          pay_type?: string | null
          performance_rating?: number | null
          phone_number?: string | null
          preferred_language?: string | null
          profile_photo_url?: string | null
          quality_score_average?: number | null
          role?: string
          tags?: string[] | null
          termination_date?: string | null
          total_revenue_generated?: number | null
          total_washes_completed?: number | null
          training_completed?: string[] | null
          two_factor_enabled?: boolean | null
          vacation_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "users_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
      wash_requests: {
        Row: {
          created_at: string
          fulfilled_at: string | null
          fulfilled_work_log_id: string | null
          id: string
          location_id: string
          portal_user_id: string
          requested_at: string
          requested_for_week: string
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fulfilled_at?: string | null
          fulfilled_work_log_id?: string | null
          id?: string
          location_id: string
          portal_user_id: string
          requested_at?: string
          requested_for_week: string
          work_item_id: string
        }
        Update: {
          created_at?: string
          fulfilled_at?: string | null
          fulfilled_work_log_id?: string | null
          id?: string
          location_id?: string
          portal_user_id?: string
          requested_at?: string
          requested_for_week?: string
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wash_requests_fulfilled_work_log_id_fkey"
            columns: ["fulfilled_work_log_id"]
            isOneToOne: false
            referencedRelation: "work_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wash_requests_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wash_requests_portal_user_id_fkey"
            columns: ["portal_user_id"]
            isOneToOne: false
            referencedRelation: "client_portal_users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wash_requests_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      work_items: {
        Row: {
          created_at: string
          id: string
          identifier: string
          is_active: boolean
          rate_config_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          identifier: string
          is_active?: boolean
          rate_config_id: string
        }
        Update: {
          created_at?: string
          id?: string
          identifier?: string
          is_active?: boolean
          rate_config_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_items_rate_config_id_fkey"
            columns: ["rate_config_id"]
            isOneToOne: false
            referencedRelation: "rate_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      work_logs: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          quantity: number
          rate_config_id: string | null
          work_date: string
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          quantity: number
          rate_config_id?: string | null
          work_date: string
          work_item_id?: string | null
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          quantity?: number
          rate_config_id?: string | null
          work_date?: string
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_logs_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_logs_rate_config_id_fkey"
            columns: ["rate_config_id"]
            isOneToOne: false
            referencedRelation: "rate_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_logs_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      work_types: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          is_service: boolean
          name: string
          rate_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_service?: boolean
          name: string
          rate_type: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          is_service?: boolean
          name?: string
          rate_type?: string
        }
        Relationships: []
      }
    }
    Views: {
      users_safe_view: {
        Row: {
          assigned_clients: string[] | null
          available_days: string[] | null
          average_wash_time_minutes: number | null
          certifications: string[] | null
          client_access_level: string | null
          created_at: string | null
          default_shift: string | null
          email: string | null
          employee_id: string | null
          hire_date: string | null
          id: string | null
          is_active: boolean | null
          last_training_date: string | null
          location_id: string | null
          manager_id: string | null
          max_daily_washes: number | null
          name: string | null
          notes: string | null
          on_vacation: boolean | null
          performance_rating: number | null
          preferred_language: string | null
          profile_photo_url: string | null
          quality_score_average: number | null
          role: string | null
          tags: string[] | null
          termination_date: string | null
          total_washes_completed: number | null
          training_completed: string[] | null
          vacation_until: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_clients?: string[] | null
          available_days?: string[] | null
          average_wash_time_minutes?: number | null
          certifications?: string[] | null
          client_access_level?: string | null
          created_at?: string | null
          default_shift?: string | null
          email?: string | null
          employee_id?: string | null
          hire_date?: string | null
          id?: string | null
          is_active?: boolean | null
          last_training_date?: string | null
          location_id?: string | null
          manager_id?: string | null
          max_daily_washes?: number | null
          name?: string | null
          notes?: string | null
          on_vacation?: boolean | null
          performance_rating?: number | null
          preferred_language?: string | null
          profile_photo_url?: string | null
          quality_score_average?: number | null
          role?: string | null
          tags?: string[] | null
          termination_date?: string | null
          total_washes_completed?: number | null
          training_completed?: string[] | null
          vacation_until?: string | null
        }
        Update: {
          assigned_clients?: string[] | null
          available_days?: string[] | null
          average_wash_time_minutes?: number | null
          certifications?: string[] | null
          client_access_level?: string | null
          created_at?: string | null
          default_shift?: string | null
          email?: string | null
          employee_id?: string | null
          hire_date?: string | null
          id?: string | null
          is_active?: boolean | null
          last_training_date?: string | null
          location_id?: string | null
          manager_id?: string | null
          max_daily_washes?: number | null
          name?: string | null
          notes?: string | null
          on_vacation?: boolean | null
          performance_rating?: number | null
          preferred_language?: string | null
          profile_photo_url?: string | null
          quality_score_average?: number | null
          role?: string | null
          tags?: string[] | null
          termination_date?: string | null
          total_washes_completed?: number | null
          training_completed?: string[] | null
          vacation_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "users_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "users_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "users_safe_view"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      assert_can_manage_sign_in: {
        Args: { _user_id: string }
        Returns: undefined
      }
      auth_last_seen: { Args: { _user_id: string }; Returns: string }
      auto_update_cutoff_date: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      can_delete_report_template: {
        Args: { _creator: string }
        Returns: boolean
      }
      disable_inactive_portal_users: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_applicable_rate: {
        Args: {
          p_client_id?: string
          p_frequency_id?: string
          p_location_id: string
          p_service_category_id?: string
          p_vehicle_type_id?: string
          p_work_date?: string
        }
        Returns: {
          is_hourly: boolean
          rate: number
          rate_source: string
        }[]
      }
      get_dealership_report_data: {
        Args: {
          p_client_ids?: string[]
          p_end_date: string
          p_location_ids?: string[]
          p_start_date: string
        }
        Returns: {
          client_email: string
          client_id: string
          client_name: string
          client_parent_company: string
          client_terms: string
          location_id: string
          location_name: string
          rate_applied: number
          total_amount: number
          vehicle_count: number
          work_date: string
        }[]
      }
      get_last_monday: { Args: Record<PropertyKey, never>; Returns: string }
      get_next_sunday: { Args: Record<PropertyKey, never>; Returns: string }
      get_payroll_production_data: {
        Args: {
          p_employee_ids?: string[]
          p_end_date: string
          p_location_ids?: string[]
          p_start_date: string
        }
        Returns: {
          client_name: string
          employee_id: string
          employee_name: string
          location_id: string
          location_name: string
          provider_employee_number: string
          total_quantity: number
          work_type_id: string
          work_type_name: string
          work_type_rate_type: string
        }[]
      }
      get_payroll_rate_sheet: {
        Args: { p_end_date: string; p_start_date: string }
        Returns: {
          employee_id: string
          employee_name: string
          last_worked: string
          provider_employee_number: string
          total_quantity: number
          work_type_id: string
          work_type_name: string
          work_type_rate_type: string
        }[]
      }
      get_portal_account_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          approval_status: string
          disabled_reason: string
          first_name: string
          is_active: boolean
          last_name: string
          onboarding_completed: boolean
          work_location: string
        }[]
      }
      get_portal_dealership_history: {
        Args: { p_end: string; p_location_id: string; p_start: string }
        Returns: {
          vehicle_count: number
          work_date: string
        }[]
      }
      get_portal_location_work_items: {
        Args: { p_location_id: string }
        Returns: {
          identifier: string
          is_requested: boolean
          requested_at: string
          work_item_id: string
          work_type_name: string
        }[]
      }
      get_portal_my_locations: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_type: string
          client_name: string
          location_id: string
          location_name: string
        }[]
      }
      get_portal_user_id: { Args: { _user_id: string }; Returns: string }
      get_portal_users_email_auth: {
        Args: Record<PropertyKey, never>
        Returns: {
          has_email_provider: boolean
          portal_user_id: string
        }[]
      }
      get_portal_work_history: {
        Args: { p_end: string; p_location_id: string; p_start: string }
        Returns: {
          identifier: string
          notes: string
          quantity: number
          work_date: string
          work_type_name: string
        }[]
      }
      get_report_data: {
        Args: {
          p_client_ids?: string[]
          p_end_date: string
          p_location_ids?: string[]
          p_start_date: string
          p_work_type_ids?: string[]
        }
        Returns: {
          client_class: string
          client_email: string
          client_id: string
          client_is_taxable: boolean
          client_name: string
          client_parent_company: string
          client_tax_jurisdiction: string
          client_tax_rate: number
          client_terms: string
          frequency: string
          location_id: string
          location_name: string
          rate: number
          total_quantity: number
          work_date: string
          work_type_id: string
          work_type_name: string
          work_type_rate_type: string
        }[]
      }
      get_super_admin_id: { Args: Record<PropertyKey, never>; Returns: string }
      get_user_display_info: {
        Args: { user_ids: string[] }
        Returns: {
          id: string
          name: string
        }[]
      }
      get_users_for_managers: {
        Args: Record<PropertyKey, never>
        Returns: {
          assigned_clients: string[]
          available_days: string[]
          average_wash_time_minutes: number
          certifications: string[]
          client_access_level: string
          created_at: string
          default_shift: string
          email: string
          employee_id: string
          hire_date: string
          id: string
          is_active: boolean
          last_training_date: string
          location_id: string
          manager_id: string
          max_daily_washes: number
          name: string
          notes: string
          on_vacation: boolean
          performance_rating: number
          preferred_language: string
          profile_photo_url: string
          quality_score_average: number
          role: string
          tags: string[]
          termination_date: string
          total_washes_completed: number
          training_completed: string[]
          vacation_until: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role_or_higher: {
        Args: {
          _required_role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_portal_approved: { Args: { _user_id: string }; Returns: boolean }
      is_portal_user: { Args: { _user_id: string }; Returns: boolean }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      lock_idle_internal_users: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      portal_has_location: {
        Args: { _location_id: string; _user_id: string }
        Returns: boolean
      }
      purge_old_activity_logs: {
        Args: { retention_days?: number }
        Returns: number
      }
      unlock_internal_user: { Args: { _user_id: string }; Returns: undefined }
    }
    Enums: {
      app_role: "employee" | "manager" | "finance" | "admin" | "super_admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["employee", "manager", "finance", "admin", "super_admin"],
    },
  },
} as const
