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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      account_verifications: {
        Row: {
          broker_id: string
          cr_number: string | null
          created_at: string
          files: Json
          id: string
          kind: string
          legal_name: string
          national_id: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submitted_by: string | null
          tax_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          broker_id: string
          cr_number?: string | null
          created_at?: string
          files?: Json
          id?: string
          kind: string
          legal_name: string
          national_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string | null
          tax_number?: string | null
          updated_at?: string
        }
        Update: {
          broker_id?: string
          cr_number?: string | null
          created_at?: string
          files?: Json
          id?: string
          kind?: string
          legal_name?: string
          national_id?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submitted_by?: string | null
          tax_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_verifications_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      app_errors: {
        Row: {
          count: number
          day: string
          fingerprint: string
          first_seen: string
          id: string
          kind: string
          last_seen: string
          message: string
          path: string | null
          stack: string | null
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          count?: number
          day?: string
          fingerprint: string
          first_seen?: string
          id?: string
          kind: string
          last_seen?: string
          message: string
          path?: string | null
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          count?: number
          day?: string
          fingerprint?: string
          first_seen?: string
          id?: string
          kind?: string
          last_seen?: string
          message?: string
          path?: string | null
          stack?: string | null
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_opens: {
        Row: {
          day: string
          device: string
          platform: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          device: string
          platform: string
        }
        Update: {
          day?: string
          device?: string
          platform?: string
        }
        Relationships: []
      }
      app_searches: {
        Row: {
          created_at: string
          device: string
          id: number
          label: string
          results: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device: string
          id?: never
          label: string
          results: number
        }
        Update: {
          created_at?: string
          device?: string
          id?: never
          label?: string
          results?: number
        }
        Relationships: []
      }
      app_private_settings: {
        Row: {
          id: number
          ideal_customer: string
        }
        Insert: {
          id?: number
          ideal_customer?: string
        }
        Update: {
          id?: number
          ideal_customer?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          android_url: string | null
          announce_ar: string | null
          announce_en: string | null
          announce_ends_at: string | null
          announce_on: boolean
          announce_popup: boolean
          announce_starts_at: string | null
          announce_url: string | null
          featured_month_price: number
          featured_week_price: number
          finishing_ratios: NonNullable<Json>
          floating_whatsapp: string | null
          id: number
          indexnow_sent_at: string | null
          ios_url: string | null
          last_backup_at: string | null
          owner_listing_co_broke_share: number | null
          plan_addon_photos: number
          plan_addon_photos_video: number
          plan_addon_pin: number
          plan_addon_video: number
          plan_addon_whatsapp: number
          plan_discount_12m: number
          plan_discount_3m: number
          plan_discount_6m: number
          plan_home_pins: number
          plan_top_tier_cap: number | null
          plan_trial_days: number
          response_sla_minutes: number
          show_demo: boolean
          site_closed: boolean
          site_closed_message: string | null
          social_autopost: boolean
          social_categories: string[]
          social_channels: string[]
          social_groups: string[]
          social_groups_since: string
          social_lookahead: number
          social_since: string | null
          social_slots: number[]
          subscription_grace_days: number
          transfer_enabled: boolean
          transfer_max_companies: number
          updated_at: string
          updated_by: string | null
          vaie_ab: NonNullable<Json>
          vaie_also: boolean
          vaie_intent: boolean
          vaie_notify: boolean
          vaie_notify_daily: number
          vaie_notify_weekly: number
          vaie_profiles: boolean
          vaie_quiet_from: number
          vaie_quiet_to: number
          vaie_ranking: boolean
          vaie_retention_days: number
          vaie_tracking: boolean
          vaie_weights: NonNullable<Json>
          wa_bot_ai: boolean
          wa_bot_enabled: boolean
          work_end_hour: number
          work_start_hour: number
        }
        ComputedFields: never
        Insert: {
          android_url?: string | null
          announce_ar?: string | null
          announce_en?: string | null
          announce_ends_at?: string | null
          announce_on?: boolean
          announce_popup?: boolean
          announce_starts_at?: string | null
          announce_url?: string | null
          featured_month_price?: number
          featured_week_price?: number
          finishing_ratios?: NonNullable<Json>
          floating_whatsapp?: string | null
          id?: number
          indexnow_sent_at?: string | null
          ios_url?: string | null
          last_backup_at?: string | null
          owner_listing_co_broke_share?: number | null
          plan_addon_photos?: number
          plan_addon_photos_video?: number
          plan_addon_pin?: number
          plan_addon_video?: number
          plan_addon_whatsapp?: number
          plan_discount_12m?: number
          plan_discount_3m?: number
          plan_discount_6m?: number
          plan_home_pins?: number
          plan_top_tier_cap?: number | null
          plan_trial_days?: number
          response_sla_minutes?: number
          show_demo?: boolean
          site_closed?: boolean
          site_closed_message?: string | null
          social_autopost?: boolean
          social_categories?: string[]
          social_channels?: string[]
          social_groups?: string[]
          social_groups_since?: string
          social_lookahead?: number
          social_since?: string | null
          social_slots?: number[]
          subscription_grace_days?: number
          transfer_enabled?: boolean
          transfer_max_companies?: number
          updated_at?: string
          updated_by?: string | null
          vaie_ab?: NonNullable<Json>
          vaie_also?: boolean
          vaie_intent?: boolean
          vaie_notify?: boolean
          vaie_notify_daily?: number
          vaie_notify_weekly?: number
          vaie_profiles?: boolean
          vaie_quiet_from?: number
          vaie_quiet_to?: number
          vaie_ranking?: boolean
          vaie_retention_days?: number
          vaie_tracking?: boolean
          vaie_weights?: NonNullable<Json>
          wa_bot_ai?: boolean
          wa_bot_enabled?: boolean
          work_end_hour?: number
          work_start_hour?: number
        }
        Update: {
          android_url?: string | null
          announce_ar?: string | null
          announce_en?: string | null
          announce_ends_at?: string | null
          announce_on?: boolean
          announce_popup?: boolean
          announce_starts_at?: string | null
          announce_url?: string | null
          featured_month_price?: number
          featured_week_price?: number
          finishing_ratios?: NonNullable<Json>
          floating_whatsapp?: string | null
          id?: number
          indexnow_sent_at?: string | null
          ios_url?: string | null
          last_backup_at?: string | null
          owner_listing_co_broke_share?: number | null
          plan_addon_photos?: number
          plan_addon_photos_video?: number
          plan_addon_pin?: number
          plan_addon_video?: number
          plan_addon_whatsapp?: number
          plan_discount_12m?: number
          plan_discount_3m?: number
          plan_discount_6m?: number
          plan_home_pins?: number
          plan_top_tier_cap?: number | null
          plan_trial_days?: number
          response_sla_minutes?: number
          show_demo?: boolean
          site_closed?: boolean
          site_closed_message?: string | null
          social_autopost?: boolean
          social_categories?: string[]
          social_channels?: string[]
          social_groups?: string[]
          social_groups_since?: string
          social_lookahead?: number
          social_since?: string | null
          social_slots?: number[]
          subscription_grace_days?: number
          transfer_enabled?: boolean
          transfer_max_companies?: number
          updated_at?: string
          updated_by?: string | null
          vaie_ab?: NonNullable<Json>
          vaie_also?: boolean
          vaie_intent?: boolean
          vaie_notify?: boolean
          vaie_notify_daily?: number
          vaie_notify_weekly?: number
          vaie_profiles?: boolean
          vaie_quiet_from?: number
          vaie_quiet_to?: number
          vaie_ranking?: boolean
          vaie_retention_days?: number
          vaie_tracking?: boolean
          vaie_weights?: NonNullable<Json>
          wa_bot_ai?: boolean
          wa_bot_enabled?: boolean
          work_end_hour?: number
          work_start_hour?: number
        }
        Relationships: []
      }
      assistant_settings: {
        Row: {
          floating: string
          id: number
          instructions: string
          updated_at: string
          updated_by: string | null
          welcome: string
        }
        ComputedFields: never
        Insert: {
          floating?: string
          id?: number
          instructions?: string
          updated_at?: string
          updated_by?: string | null
          welcome?: string
        }
        Update: {
          floating?: string
          id?: number
          instructions?: string
          updated_at?: string
          updated_by?: string | null
          welcome?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor: string | null
          actor_label: string | null
          at: string
          changes: NonNullable<Json>
          id: number
          row_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: string | null
          actor_label?: string | null
          at?: string
          changes?: NonNullable<Json>
          id?: never
          row_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor?: string | null
          actor_label?: string | null
          at?: string
          changes?: NonNullable<Json>
          id?: never
          row_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      auth_events: {
        Row: {
          created_at: string
          detail: string | null
          event: string
          id: string
          phone_masked: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          event: string
          id?: string
          phone_masked?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: string | null
          event?: string
          id?: string
          phone_masked?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      broker_blocks: {
        Row: {
          blocked_id: string
          broker_id: string
          created_at: string
          created_by: string | null
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          broker_id: string
          created_at?: string
          created_by?: string | null
        }
        Update: {
          blocked_id?: string
          broker_id?: string
          created_at?: string
          created_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "broker_blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "broker_blocks_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      brokers: {
        Row: {
          access_until: string | null
          account_type: string
          address: string | null
          areas: string[]
          bio: string | null
          commercial_register: string | null
          contact_person: string | null
          created_at: string
          deleted_at: string | null
          email: string | null
          facebook: string | null
          id: string
          is_active: boolean
          is_demo: boolean
          name: string
          phone: string | null
          photo_url: string | null
          plan_badge: boolean
          plan_exempt: boolean
          plan_id: string | null
          rejected_at: string | null
          review_note: string | null
          show_contact: boolean
          slug: string
          specialty: string | null
          suspended_at: string | null
          updated_at: string
          user_id: string | null
          valunivo_sync: boolean
          verified_at?: string | null // release 82; not in admin_brokers() / my_account() lists on older databases
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          access_until?: string | null
          account_type?: string
          address?: string | null
          areas?: string[]
          bio?: string | null
          commercial_register?: string | null
          contact_person?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          facebook?: string | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          name: string
          phone?: string | null
          photo_url?: string | null
          plan_badge?: boolean
          plan_exempt?: boolean
          plan_id?: string | null
          rejected_at?: string | null
          review_note?: string | null
          show_contact?: boolean
          slug: string
          specialty?: string | null
          suspended_at?: string | null
          updated_at?: string
          user_id?: string | null
          valunivo_sync?: boolean // filled by the brokers_valunivo_guard trigger
          verified_at?: string | null
          whatsapp?: string | null
        }
        Update: {
          access_until?: string | null
          account_type?: string
          address?: string | null
          areas?: string[]
          bio?: string | null
          commercial_register?: string | null
          contact_person?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          facebook?: string | null
          id?: string
          is_active?: boolean
          is_demo?: boolean
          name?: string
          phone?: string | null
          photo_url?: string | null
          plan_badge?: boolean
          plan_exempt?: boolean
          plan_id?: string | null
          rejected_at?: string | null
          review_note?: string | null
          show_contact?: boolean
          slug?: string
          specialty?: string | null
          suspended_at?: string | null
          updated_at?: string
          user_id?: string | null
          valunivo_sync?: boolean
          verified_at?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brokers_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      commission_payments: {
        Row: {
          amount: number
          commission_id: string
          created_at: string
          id: string
          method: string
          notes: string | null
          paid_on: string
          proof_path: string | null
          recorded_by: string | null
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          commission_id: string
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_on?: string
          proof_path?: string | null
          recorded_by?: string | null
          reference?: string | null
        }
        Update: {
          amount?: number
          commission_id?: string
          created_at?: string
          id?: string
          method?: string
          notes?: string | null
          paid_on?: string
          proof_path?: string | null
          recorded_by?: string | null
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "commission_payments_commission_id_fkey"
            columns: ["commission_id"]
            isOneToOne: false
            referencedRelation: "commissions"
            referencedColumns: ["id"]
          },
        ]
      }
      commissions: {
        Row: {
          agreement_id: string | null
          approved_at: string | null
          approved_by: string | null
          basis_value: number | null
          broker_id: string | null
          commission_no: number
          created_at: string
          deal_id: string
          due_date: string | null
          due_reminded_on: string | null
          expected_amount: number | null
          fixed_amount: number | null
          id: string
          paid_amount: number
          rate: number | null
          status: string
          status_note: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          basis_value?: number | null
          broker_id?: string | null
          commission_no?: never
          created_at?: string
          deal_id: string
          due_date?: string | null
          due_reminded_on?: string | null
          expected_amount?: number | null
          fixed_amount?: number | null
          id?: string
          paid_amount?: number
          rate?: number | null
          status?: string
          status_note?: string | null
          updated_at?: string
        }
        Update: {
          agreement_id?: string | null
          approved_at?: string | null
          approved_by?: string | null
          basis_value?: number | null
          broker_id?: string | null
          commission_no?: never
          created_at?: string
          deal_id?: string
          due_date?: string | null
          due_reminded_on?: string | null
          expected_amount?: number | null
          fixed_amount?: number | null
          id?: string
          paid_amount?: number
          rate?: number | null
          status?: string
          status_note?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "commissions_agreement_id_fkey"
            columns: ["agreement_id"]
            isOneToOne: false
            referencedRelation: "company_agreements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "commissions_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      company_agreements: {
        Row: {
          approved_at: string
          approved_by: string | null
          broker_id: string
          created_at: string
          deal_type: string
          effective_from: string
          effective_to: string | null
          fixed_amount: number | null
          id: string
          notes: string | null
          rate: number | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string
          approved_by?: string | null
          broker_id: string
          created_at?: string
          deal_type?: string
          effective_from?: string
          effective_to?: string | null
          fixed_amount?: number | null
          id?: string
          notes?: string | null
          rate?: number | null
        }
        Update: {
          approved_at?: string
          approved_by?: string | null
          broker_id?: string
          created_at?: string
          deal_type?: string
          effective_from?: string
          effective_to?: string | null
          fixed_amount?: number | null
          id?: string
          notes?: string | null
          rate?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "company_agreements_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      company_members: {
        Row: {
          added_by: string | null
          company_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          phone: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          company_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          phone: string
          role?: string
          updated_at?: string
        }
        Update: {
          added_by?: string | null
          company_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          phone?: string
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      compound_activity: {
        Row: {
          actor: string | null
          actor_label: string | null
          compound_id: string
          created_at: string
          id: number
          kind: string
          summary: string
          unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          actor?: string | null
          actor_label?: string | null
          compound_id: string
          created_at?: string
          id?: never
          kind: string
          summary: string
          unit_id?: string | null
        }
        Update: {
          actor?: string | null
          actor_label?: string | null
          compound_id?: string
          created_at?: string
          id?: never
          kind?: string
          summary?: string
          unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "compound_activity_compound_id_fkey"
            columns: ["compound_id"]
            isOneToOne: false
            referencedRelation: "compounds"
            referencedColumns: ["id"]
          },
        ]
      }
      compound_members: {
        Row: {
          added_by: string | null
          compound_id: string
          created_at: string
          id: string
          member_id: string | null
          role: string
          staff_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          compound_id: string
          created_at?: string
          id?: string
          member_id?: string | null
          role?: string
          staff_user_id?: string | null
        }
        Update: {
          added_by?: string | null
          compound_id?: string
          created_at?: string
          id?: string
          member_id?: string | null
          role?: string
          staff_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "compound_members_compound_id_fkey"
            columns: ["compound_id"]
            isOneToOne: false
            referencedRelation: "compounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "compound_members_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      compound_units: {
        Row: {
          baths: number | null
          building: string | null
          code: string | null
          compound_id: string
          created_at: string
          finishing: string | null
          floor: string | null
          id: string
          notes: string | null
          price: number | null
          rooms: number | null
          size: number
          status: string
          unit_no: number
          unit_type: string
          updated_at: string
          unit_label: string | null
        }
        ComputedFields: "unit_label"
        Insert: {
          baths?: number | null
          building?: string | null
          code?: string | null
          compound_id: string
          created_at?: string
          finishing?: string | null
          floor?: string | null
          id?: string
          notes?: string | null
          price?: number | null
          rooms?: number | null
          size?: number
          status?: string
          unit_no?: number
          unit_type: string
          updated_at?: string
        }
        Update: {
          baths?: number | null
          building?: string | null
          code?: string | null
          compound_id?: string
          created_at?: string
          finishing?: string | null
          floor?: string | null
          id?: string
          notes?: string | null
          price?: number | null
          rooms?: number | null
          size?: number
          status?: string
          unit_no?: number
          unit_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "compound_units_compound_id_fkey"
            columns: ["compound_id"]
            isOneToOne: false
            referencedRelation: "compounds"
            referencedColumns: ["id"]
          },
        ]
      }
      compounds: {
        Row: {
          amenities: string[]
          area: string | null
          city: string | null
          co_broke_share: number | null
          created_at: string
          created_by: string | null
          delivery_date: string | null
          delivery_year: number | null
          description: string | null
          developer_id: string | null
          developer_name: string | null
          down_payment_pct: number | null
          handed_over_at: string | null
          id: string
          images: string[]
          installment_years: number | null
          is_active: boolean
          is_featured: boolean
          lat: number | null
          lng: number | null
          location: string | null
          logo_url: string | null
          name: string
          payment_plans: string | null
          review_note: string | null
          review_status: Database["public"]["Enums"]["review_status"]
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amenities?: string[]
          area?: string | null
          city?: string | null
          co_broke_share?: number | null
          created_at?: string
          created_by?: string | null
          delivery_date?: string | null
          delivery_year?: number | null
          description?: string | null
          developer_id?: string | null
          developer_name?: string | null
          down_payment_pct?: number | null
          handed_over_at?: string | null
          id?: string
          images?: string[]
          installment_years?: number | null
          is_active?: boolean
          is_featured?: boolean
          lat?: number | null
          lng?: number | null
          location?: string | null
          logo_url?: string | null
          name: string
          payment_plans?: string | null
          review_note?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          sort_order?: number
          updated_at?: string
        }
        Update: {
          amenities?: string[]
          area?: string | null
          city?: string | null
          co_broke_share?: number | null
          created_at?: string
          created_by?: string | null
          delivery_date?: string | null
          delivery_year?: number | null
          description?: string | null
          developer_id?: string | null
          developer_name?: string | null
          down_payment_pct?: number | null
          handed_over_at?: string | null
          id?: string
          images?: string[]
          installment_years?: number | null
          is_active?: boolean
          is_featured?: boolean
          lat?: number | null
          lng?: number | null
          location?: string | null
          logo_url?: string | null
          name?: string
          payment_plans?: string | null
          review_note?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "compounds_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          created_at: string
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          note: string | null
          reason: string
          reporter: string
          status: string
          target_id: string
          title: string | null
          url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind: string
          note?: string | null
          reason: string
          reporter?: string
          status?: string
          target_id: string
          title?: string | null
          url?: string | null
        }
        Update: {
          created_at?: string
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          reason?: string
          reporter?: string
          status?: string
          target_id?: string
          title?: string | null
          url?: string | null
        }
        Relationships: []
      }
      deal_documents: {
        Row: {
          created_at: string
          deal_id: string
          file_name: string
          file_path: string
          id: string
          kind: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deal_id: string
          file_name: string
          file_path: string
          id?: string
          kind: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          deal_id?: string
          file_name?: string
          file_path?: string
          id?: string
          kind?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deal_documents_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          broker_id: string | null
          brokerage_total: number | null
          contract_date: string | null
          contract_value: number | null
          created_at: string
          created_by: string | null
          deal_no: number
          deal_type: string
          docs_reminded_at: string | null
          id: string
          lead_id: string
          project_unit_id: string | null
          property_id: string | null
          rent_end: string | null
          rent_monthly: number | null
          rent_start: string | null
          reservation_amount: number | null
          reservation_date: string | null
          review_note: string | null
          review_reminded_at: string | null
          review_status: string
          reviewed_at: string | null
          reviewed_by: string | null
          sale_date: string | null
          sale_requested_at: string | null
          sale_value: number | null
          unit_desc: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          broker_id?: string | null
          brokerage_total?: number | null
          contract_date?: string | null
          contract_value?: number | null
          created_at?: string
          created_by?: string | null
          deal_no?: never
          deal_type?: string
          docs_reminded_at?: string | null
          id?: string
          lead_id: string
          project_unit_id?: string | null
          property_id?: string | null
          rent_end?: string | null
          rent_monthly?: number | null
          rent_start?: string | null
          reservation_amount?: number | null
          reservation_date?: string | null
          review_note?: string | null
          review_reminded_at?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sale_date?: string | null
          sale_requested_at?: string | null
          sale_value?: number | null
          unit_desc?: string | null
          updated_at?: string
        }
        Update: {
          broker_id?: string | null
          brokerage_total?: number | null
          contract_date?: string | null
          contract_value?: number | null
          created_at?: string
          created_by?: string | null
          deal_no?: never
          deal_type?: string
          docs_reminded_at?: string | null
          id?: string
          lead_id?: string
          project_unit_id?: string | null
          property_id?: string | null
          rent_end?: string | null
          rent_monthly?: number | null
          rent_start?: string | null
          reservation_amount?: number | null
          reservation_date?: string | null
          review_note?: string | null
          review_reminded_at?: string | null
          review_status?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          sale_date?: string | null
          sale_requested_at?: string | null
          sale_value?: number | null
          unit_desc?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deals_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: true
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_project_unit_id_fkey"
            columns: ["project_unit_id"]
            isOneToOne: false
            referencedRelation: "project_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_message_reads: {
        Row: {
          last_read_at: string
          side: string
          thread_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          side: string
          thread_id: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          side?: string
          thread_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_message_reads_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "direct_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_messages: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          attachment_type: string | null
          body: string | null
          created_at: string
          id: string
          masked: boolean
          report_reason: string | null
          reported_at: string | null
          reported_by: string | null
          sender_id: string
          sender_label: string
          sender_side: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_type?: string | null
          body?: string | null
          created_at?: string
          id?: string
          masked?: boolean
          report_reason?: string | null
          reported_at?: string | null
          reported_by?: string | null
          sender_id: string
          sender_label: string
          sender_side: string
          thread_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_type?: string | null
          body?: string | null
          created_at?: string
          id?: string
          masked?: boolean
          report_reason?: string | null
          reported_at?: string | null
          reported_by?: string | null
          sender_id?: string
          sender_label?: string
          sender_side?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "direct_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      direct_threads: {
        Row: {
          broker_a: string
          broker_b: string | null
          closed_at: string | null
          closed_by: string | null
          created_at: string
          created_by: string | null
          id: string
          last_message_at: string | null
        }
        ComputedFields: never
        Insert: {
          broker_a: string
          broker_b?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_message_at?: string | null
        }
        Update: {
          broker_a?: string
          broker_b?: string | null
          closed_at?: string | null
          closed_by?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_message_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "direct_threads_broker_a_fkey"
            columns: ["broker_a"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "direct_threads_broker_b_fkey"
            columns: ["broker_b"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      favorites: {
        Row: {
          created_at: string
          property_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          property_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          property_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      home_ads: {
        Row: {
          bg_color: string | null
          bg_image: string | null
          body_ar: string | null
          body_en: string | null
          card_lines_ar: string[]
          card_lines_en: string[]
          created_at: string
          created_by: string | null
          ends_at: string | null
          highlight_ar: string | null
          highlight_en: string | null
          id: string
          is_active: boolean
          link_url: string | null
          logo_url: string | null
          main_image: string | null
          replay_seconds: number
          side_images: string[]
          sort_order: number
          starts_at: string | null
          strip_images: string[]
          title_ar: string
          title_en: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bg_color?: string | null
          bg_image?: string | null
          body_ar?: string | null
          body_en?: string | null
          card_lines_ar?: string[]
          card_lines_en?: string[]
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          highlight_ar?: string | null
          highlight_en?: string | null
          id?: string
          is_active?: boolean
          link_url?: string | null
          logo_url?: string | null
          main_image?: string | null
          replay_seconds?: number
          side_images?: string[]
          sort_order?: number
          starts_at?: string | null
          strip_images?: string[]
          title_ar: string
          title_en?: string | null
          updated_at?: string
        }
        Update: {
          bg_color?: string | null
          bg_image?: string | null
          body_ar?: string | null
          body_en?: string | null
          card_lines_ar?: string[]
          card_lines_en?: string[]
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          highlight_ar?: string | null
          highlight_en?: string | null
          id?: string
          is_active?: boolean
          link_url?: string | null
          logo_url?: string | null
          main_image?: string | null
          replay_seconds?: number
          side_images?: string[]
          sort_order?: number
          starts_at?: string | null
          strip_images?: string[]
          title_ar?: string
          title_en?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      industrial_activities: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      industrial_zones: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      investment_opportunities: {
        Row: {
          activity: string
          area: string
          broker_id: string | null
          built_area: number | null
          city: string
          created_at: string
          deal_kind: string
          details: string | null
          expected_return: number | null
          id: string
          images: string[]
          investment_max: number | null
          investment_min: number | null
          is_featured: boolean
          kind: string
          land_area: number | null
          lat: number | null
          licenses: string | null
          lng: number | null
          location_note: string | null
          offered_share: number | null
          opp_no: number
          review_note: string | null
          review_status: string
          submitted_by: string | null
          teaser: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity: string
          area: string
          broker_id?: string | null
          built_area?: number | null
          city: string
          created_at?: string
          deal_kind: string
          details?: string | null
          expected_return?: number | null
          id?: string
          images?: string[]
          investment_max?: number | null
          investment_min?: number | null
          is_featured?: boolean
          kind: string
          land_area?: number | null
          lat?: number | null
          licenses?: string | null
          lng?: number | null
          location_note?: string | null
          offered_share?: number | null
          opp_no?: never
          review_note?: string | null
          review_status?: string
          submitted_by?: string | null
          teaser: string
          title: string
          updated_at?: string
        }
        Update: {
          activity?: string
          area?: string
          broker_id?: string | null
          built_area?: number | null
          city?: string
          created_at?: string
          deal_kind?: string
          details?: string | null
          expected_return?: number | null
          id?: string
          images?: string[]
          investment_max?: number | null
          investment_min?: number | null
          is_featured?: boolean
          kind?: string
          land_area?: number | null
          lat?: number | null
          licenses?: string | null
          lng?: number | null
          location_note?: string | null
          offered_share?: number | null
          opp_no?: never
          review_note?: string | null
          review_status?: string
          submitted_by?: string | null
          teaser?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "investment_opportunities_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      investment_requests: {
        Row: {
          budget: number | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          investor_id: string
          lead_id: string | null
          message: string | null
          name: string
          opportunity_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          budget?: number | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          investor_id?: string
          lead_id?: string | null
          message?: string | null
          name: string
          opportunity_id: string
          status?: string
        }
        Update: {
          budget?: number | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          investor_id?: string
          lead_id?: string | null
          message?: string | null
          name?: string
          opportunity_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "investment_requests_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investment_requests_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "investment_opportunities"
            referencedColumns: ["id"]
          },
        ]
      }
      investor_profiles: {
        Row: {
          areas: string[]
          budget_max: number | null
          budget_min: number | null
          created_at: string
          kinds: string[]
          name: string
          notify: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          areas?: string[]
          budget_max?: number | null
          budget_min?: number | null
          created_at?: string
          kinds?: string[]
          name: string
          notify?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          areas?: string[]
          budget_max?: number | null
          budget_min?: number | null
          created_at?: string
          kinds?: string[]
          name?: string
          notify?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      job_runs: {
        Row: {
          error: string | null
          finished_at: string | null
          id: number
          job: string
          result: Json | null
          started_at: string
        }
        ComputedFields: never
        Insert: {
          error?: string | null
          finished_at?: string | null
          id?: never
          job: string
          result?: Json | null
          started_at?: string
        }
        Update: {
          error?: string | null
          finished_at?: string | null
          id?: never
          job?: string
          result?: Json | null
          started_at?: string
        }
        Relationships: []
      }
      lead_activities: {
        Row: {
          actor_id: string | null
          created_at: string
          id: string
          kind: string
          lead_id: string
          outcome: string | null
          summary: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind: string
          lead_id: string
          outcome?: string | null
          summary: string
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          id?: string
          kind?: string
          lead_id?: string
          outcome?: string | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_assignments: {
        Row: {
          broker_id: string | null
          changed_by: string | null
          created_at: string
          deadline_at: string | null
          end_reason: string | null
          ended_at: string | null
          id: string
          lead_id: string
          member_id: string | null
          note: string | null
          outcome: string | null
          source: string | null
          staff_id: string | null
        }
        ComputedFields: never
        Insert: {
          broker_id?: string | null
          changed_by?: string | null
          created_at?: string
          deadline_at?: string | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          lead_id: string
          member_id?: string | null
          note?: string | null
          outcome?: string | null
          source?: string | null
          staff_id?: string | null
        }
        Update: {
          broker_id?: string | null
          changed_by?: string | null
          created_at?: string
          deadline_at?: string | null
          end_reason?: string | null
          ended_at?: string | null
          id?: string
          lead_id?: string
          member_id?: string | null
          note?: string | null
          outcome?: string | null
          source?: string | null
          staff_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_assignments_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_assignments_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_assignments_member_id_fkey"
            columns: ["member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_message_reads: {
        Row: {
          last_read_at: string
          lead_id: string
          side: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          lead_id: string
          side: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          lead_id?: string
          side?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_message_reads_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_messages: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          attachment_type: string | null
          body: string | null
          created_at: string
          id: string
          lead_id: string
          masked: boolean
          report_reason: string | null
          reported_at: string | null
          reported_by: string | null
          sender_id: string
          sender_label: string
          sender_side: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_type?: string | null
          body?: string | null
          created_at?: string
          id?: string
          lead_id: string
          masked?: boolean
          report_reason?: string | null
          reported_at?: string | null
          reported_by?: string | null
          sender_id: string
          sender_label: string
          sender_side: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_type?: string | null
          body?: string | null
          created_at?: string
          id?: string
          lead_id?: string
          masked?: boolean
          report_reason?: string | null
          reported_at?: string | null
          reported_by?: string | null
          sender_id?: string
          sender_label?: string
          sender_side?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_messages_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          admin_queue_at: string | null
          admin_queue_reason: string | null
          ai_score: number | null
          ai_score_attempts: number
          ai_scored_at: string | null
          ai_summary: string | null
          ai_worth_call: boolean | null
          area: string | null
          asking_price: number | null
          assigned_broker_id: string | null
          assigned_member_id: string | null
          assigned_staff_id: string | null
          budget: number | null
          campaign: string | null
          chat_closed_at: string | null
          chat_closed_by: string | null
          compound_id: string | null
          compound_unit_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          details: string | null
          device: string | null
          external_ref: string | null
          first_broker_id: string | null
          first_referred_at: string | null
          first_response_at: string | null
          first_response_by: string | null
          first_response_outcome: string | null
          follow_up_at: string | null
          id: string
          intent_at: string | null
          intent_confidence: string | null
          intent_notified_at: string | null
          intent_reasons: NonNullable<Json>
          intent_score: number | null
          kind: string
          lead_no: number
          lost_reason: string | null
          name: string
          notes: string | null
          opportunity_id: string | null
          original_source: string
          phone: string
          phone_norm: string | null
          phone_verified: boolean
          project_id: string | null
          project_unit_id: string | null
          property_id: string | null
          property_type: string | null
          purpose: string | null
          referral_id: string | null
          referred_at: string | null
          reminded_follow_up_at: string | null
          reminded_visit_at: string | null
          route_pool: string[] | null
          routed_rule_id: string | null
          size_m2: number | null
          sla_alerted_at: string | null
          sla_escalated_at: string | null
          source: string
          source_note: string | null
          stage: Database["public"]["Enums"]["lead_stage"]
          stage_changed_at: string | null
          transfer_deadline_at: string | null
          updated_at: string
          utm: Json | null
          valunivo_sync: boolean
          via_broker_id: string | null
          visit_at: string | null
          wanted_lead_id: string | null
          wanted_note: string | null
          wanted_public: boolean
          wanted_until: string | null
          lead_chat_enabled: boolean | null
          lead_title: string | null
          next_transfer_company: string | null
          vaie_lead_targets: string[] | null
          valunivo_lead_account: string | null
          valunivo_lead_payload: Json | null
          wanted_is_open: boolean | null
        }
        ComputedFields:
          | "lead_chat_enabled"
          | "lead_title"
          | "next_transfer_company"
          | "vaie_lead_targets"
          | "valunivo_lead_account"
          | "valunivo_lead_payload"
          | "wanted_is_open"
        Insert: {
          admin_queue_at?: string | null
          admin_queue_reason?: string | null
          ai_score?: number | null
          ai_score_attempts?: number
          ai_scored_at?: string | null
          ai_summary?: string | null
          ai_worth_call?: boolean | null
          area?: string | null
          asking_price?: number | null
          assigned_broker_id?: string | null
          assigned_member_id?: string | null
          assigned_staff_id?: string | null
          budget?: number | null
          campaign?: string | null
          chat_closed_at?: string | null
          chat_closed_by?: string | null
          compound_id?: string | null
          compound_unit_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          details?: string | null
          device?: string | null
          external_ref?: string | null
          first_broker_id?: string | null
          first_referred_at?: string | null
          first_response_at?: string | null
          first_response_by?: string | null
          first_response_outcome?: string | null
          follow_up_at?: string | null
          id?: string
          intent_at?: string | null
          intent_confidence?: string | null
          intent_notified_at?: string | null
          intent_reasons?: NonNullable<Json>
          intent_score?: number | null
          kind?: string
          lead_no?: never
          lost_reason?: string | null
          name: string
          notes?: string | null
          opportunity_id?: string | null
          original_source: string
          phone: string
          phone_norm?: never
          phone_verified?: boolean
          project_id?: string | null
          project_unit_id?: string | null
          property_id?: string | null
          property_type?: string | null
          purpose?: string | null
          referral_id?: string | null
          referred_at?: string | null
          reminded_follow_up_at?: string | null
          reminded_visit_at?: string | null
          route_pool?: string[] | null
          routed_rule_id?: string | null
          size_m2?: number | null
          sla_alerted_at?: string | null
          sla_escalated_at?: string | null
          source?: string
          source_note?: string | null
          stage?: Database["public"]["Enums"]["lead_stage"]
          stage_changed_at?: string | null
          transfer_deadline_at?: string | null
          updated_at?: string
          utm?: Json | null
          valunivo_sync?: boolean
          via_broker_id?: string | null
          visit_at?: string | null
          wanted_lead_id?: string | null
          wanted_note?: string | null
          wanted_public?: boolean
          wanted_until?: string | null
        }
        Update: {
          admin_queue_at?: string | null
          admin_queue_reason?: string | null
          ai_score?: number | null
          ai_score_attempts?: number
          ai_scored_at?: string | null
          ai_summary?: string | null
          ai_worth_call?: boolean | null
          area?: string | null
          asking_price?: number | null
          assigned_broker_id?: string | null
          assigned_member_id?: string | null
          assigned_staff_id?: string | null
          budget?: number | null
          campaign?: string | null
          chat_closed_at?: string | null
          chat_closed_by?: string | null
          compound_id?: string | null
          compound_unit_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          details?: string | null
          device?: string | null
          external_ref?: string | null
          first_broker_id?: string | null
          first_referred_at?: string | null
          first_response_at?: string | null
          first_response_by?: string | null
          first_response_outcome?: string | null
          follow_up_at?: string | null
          id?: string
          intent_at?: string | null
          intent_confidence?: string | null
          intent_notified_at?: string | null
          intent_reasons?: NonNullable<Json>
          intent_score?: number | null
          kind?: string
          lead_no?: never
          lost_reason?: string | null
          name?: string
          notes?: string | null
          opportunity_id?: string | null
          original_source?: string
          phone?: string
          phone_norm?: never
          phone_verified?: boolean
          project_id?: string | null
          project_unit_id?: string | null
          property_id?: string | null
          property_type?: string | null
          purpose?: string | null
          referral_id?: string | null
          referred_at?: string | null
          reminded_follow_up_at?: string | null
          reminded_visit_at?: string | null
          route_pool?: string[] | null
          routed_rule_id?: string | null
          size_m2?: number | null
          sla_alerted_at?: string | null
          sla_escalated_at?: string | null
          source?: string
          source_note?: string | null
          stage?: Database["public"]["Enums"]["lead_stage"]
          stage_changed_at?: string | null
          transfer_deadline_at?: string | null
          updated_at?: string
          utm?: Json | null
          valunivo_sync?: boolean
          via_broker_id?: string | null
          visit_at?: string | null
          wanted_lead_id?: string | null
          wanted_note?: string | null
          wanted_public?: boolean
          wanted_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_broker_id_fkey"
            columns: ["assigned_broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_assigned_member_id_fkey"
            columns: ["assigned_member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_compound_id_fkey"
            columns: ["compound_id"]
            isOneToOne: false
            referencedRelation: "compounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_compound_unit_id_fkey"
            columns: ["compound_unit_id"]
            isOneToOne: false
            referencedRelation: "compound_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_first_broker_id_fkey"
            columns: ["first_broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_opportunity_id_fkey"
            columns: ["opportunity_id"]
            isOneToOne: false
            referencedRelation: "investment_opportunities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_project_unit_id_fkey"
            columns: ["project_unit_id"]
            isOneToOne: false
            referencedRelation: "project_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_routed_rule_id_fkey"
            columns: ["routed_rule_id"]
            isOneToOne: false
            referencedRelation: "routing_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_via_broker_id_fkey"
            columns: ["via_broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_wanted_lead_id_fkey"
            columns: ["wanted_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_pins: {
        Row: {
          broker_id: string | null
          created_by: string | null
          ends_at: string
          extra: boolean
          id: string
          phone: string | null
          property_id: string
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          broker_id?: string | null
          created_by?: string | null
          ends_at: string
          extra?: boolean
          id?: string
          phone?: string | null
          property_id: string
          starts_at?: string
        }
        Update: {
          broker_id?: string | null
          created_by?: string | null
          ends_at?: string
          extra?: boolean
          id?: string
          phone?: string | null
          property_id?: string
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "listing_pins_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "listing_pins_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_stat_seen: {
        Row: {
          day: string
          device: string
          kind: string
          property_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          device: string
          kind: string
          property_id: string
        }
        Update: {
          day?: string
          device?: string
          kind?: string
          property_id?: string
        }
        Relationships: []
      }
      listing_stats_daily: {
        Row: {
          contacts: number
          day: string
          impressions: number
          property_id: string
          sources: NonNullable<Json>
          views: number
        }
        ComputedFields: never
        Insert: {
          contacts?: number
          day: string
          impressions?: number
          property_id: string
          sources?: NonNullable<Json>
          views?: number
        }
        Update: {
          contacts?: number
          day?: string
          impressions?: number
          property_id?: string
          sources?: NonNullable<Json>
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "listing_stats_daily_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          area: string | null
          area_en: string | null
          city: string
          city_en: string | null
          created_at: string
          created_by: string | null
          id: string
          reviewed_at: string | null
          sort: number
          source: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          area_en?: string | null
          city: string
          city_en?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          reviewed_at?: string | null
          sort?: number
          source?: string | null
          status?: string
        }
        Update: {
          area?: string | null
          area_en?: string | null
          city?: string
          city_en?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          reviewed_at?: string | null
          sort?: number
          source?: string | null
          status?: string
        }
        Relationships: []
      }
      malls: {
        Row: {
          created_at: string
          description: string | null
          developer_id: string | null
          id: string
          images: string[]
          is_active: boolean
          kind: string
          lat: number | null
          lng: number | null
          location: string | null
          logo_url: string | null
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          developer_id?: string | null
          id?: string
          images?: string[]
          is_active?: boolean
          kind?: string
          lat?: number | null
          lng?: number | null
          location?: string | null
          logo_url?: string | null
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          developer_id?: string | null
          id?: string
          images?: string[]
          is_active?: boolean
          kind?: string
          lat?: number | null
          lng?: number | null
          location?: string | null
          logo_url?: string | null
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "malls_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      message_routes: {
        Row: {
          company_id: string
          created_at: string
          id: string
          last_member_id: string | null
          last_routed_at: string | null
          member_ids: string[]
          mode: string
          scope_id: string | null
          scope_kind: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          last_member_id?: string | null
          last_routed_at?: string | null
          member_ids: string[]
          mode?: string
          scope_id?: string | null
          scope_kind: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          last_member_id?: string | null
          last_routed_at?: string | null
          member_ids?: string[]
          mode?: string
          scope_id?: string | null
          scope_kind?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_routes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          created_at: string
          push_types: string[] | null
          smart_enabled: boolean
          updated_at: string
          user_id: string
          whatsapp_enabled: boolean
          whatsapp_phone: string | null
          whatsapp_types: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          push_types?: string[] | null
          smart_enabled?: boolean
          updated_at?: string
          user_id: string
          whatsapp_enabled?: boolean
          whatsapp_phone?: string | null
          whatsapp_types?: string[]
        }
        Update: {
          created_at?: string
          push_types?: string[] | null
          smart_enabled?: boolean
          updated_at?: string
          user_id?: string
          whatsapp_enabled?: boolean
          whatsapp_phone?: string | null
          whatsapp_types?: string[]
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          message: string
          metadata: NonNullable<Json>
          push_sent_at: string | null
          push_status: string | null
          related_id: string | null
          related_url: string | null
          title: string
          type: string
          user_id: string
          whatsapp_error: string | null
          whatsapp_message_id: string | null
          whatsapp_sent_at: string | null
          whatsapp_status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          metadata?: NonNullable<Json>
          push_sent_at?: string | null
          push_status?: string | null
          related_id?: string | null
          related_url?: string | null
          title: string
          type: string
          user_id: string
          whatsapp_error?: string | null
          whatsapp_message_id?: string | null
          whatsapp_sent_at?: string | null
          whatsapp_status?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          message?: string
          metadata?: NonNullable<Json>
          push_sent_at?: string | null
          push_status?: string | null
          related_id?: string | null
          related_url?: string | null
          title?: string
          type?: string
          user_id?: string
          whatsapp_error?: string | null
          whatsapp_message_id?: string | null
          whatsapp_sent_at?: string | null
          whatsapp_status?: string | null
        }
        Relationships: []
      }
      owner_plan_grants: {
        Row: {
          amount: number | null
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          is_trial: boolean
          months: number | null
          note: string | null
          paid_amount: number
          paid_at: string | null
          payment_method: string | null
          payment_note: string | null
          phone: string
          plan_id: string
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          is_trial?: boolean
          months?: number | null
          note?: string | null
          paid_amount?: number
          paid_at?: string | null
          payment_method?: string | null
          payment_note?: string | null
          phone: string
          plan_id: string
          starts_at?: string
          status?: string
        }
        Update: {
          amount?: number | null
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          is_trial?: boolean
          months?: number | null
          note?: string | null
          paid_amount?: number
          paid_at?: string | null
          payment_method?: string | null
          payment_note?: string | null
          phone?: string
          plan_id?: string
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_plan_grants_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          broker_id: string | null
          created_at: string
          created_by: string | null
          currency: string
          failed_reason: string | null
          feature_days: number | null
          id: string
          method: string | null
          note: string | null
          paid_at: string | null
          payment_no: number
          period: string | null
          plan_id: string | null
          property_id: string | null
          provider: string
          provider_order_id: string | null
          provider_txn_id: string | null
          purpose: string
          refunded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failed_reason?: string | null
          feature_days?: number | null
          id?: string
          method?: string | null
          note?: string | null
          paid_at?: string | null
          payment_no?: never
          period?: string | null
          plan_id?: string | null
          property_id?: string | null
          provider?: string
          provider_order_id?: string | null
          provider_txn_id?: string | null
          purpose: string
          refunded_at?: string | null
          status?: string
        }
        Update: {
          amount?: number
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          failed_reason?: string | null
          feature_days?: number | null
          id?: string
          method?: string | null
          note?: string | null
          paid_at?: string | null
          payment_no?: never
          period?: string | null
          plan_id?: string | null
          property_id?: string | null
          provider?: string
          provider_order_id?: string | null
          provider_txn_id?: string | null
          purpose?: string
          refunded_at?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_requests: {
        Row: {
          amount: number
          broker_id: string | null
          created_at: string
          created_by: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          months: number
          note: string | null
          phone: string | null
          plan_id: string
          request_no: number
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          months: number
          note?: string | null
          phone?: string | null
          plan_id: string
          request_no?: never
          status?: string
        }
        Update: {
          amount?: number
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          months?: number
          note?: string | null
          phone?: string | null
          plan_id?: string
          request_no?: never
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_requests_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_requests_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_spotlights: {
        Row: {
          broker_id: string | null
          created_at: string
          created_by: string | null
          day: string
          id: string
          phone: string | null
          property_id: string
        }
        ComputedFields: never
        Insert: {
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          day: string
          id?: string
          phone?: string | null
          property_id: string
        }
        Update: {
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          day?: string
          id?: string
          phone?: string | null
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_spotlights_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_spotlights_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_tasks: {
        Row: {
          broker_id: string | null
          created_at: string
          created_by: string | null
          handled_at: string | null
          handled_by: string | null
          id: string
          kind: string
          note: string | null
          phone: string | null
          price: number
          property_id: string | null
          scheduled_for: string | null
          status: string
          task_no: number
          team_note: string | null
        }
        ComputedFields: never
        Insert: {
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind: string
          note?: string | null
          phone?: string | null
          price?: number
          property_id?: string | null
          scheduled_for?: string | null
          status?: string
          task_no?: never
          team_note?: string | null
        }
        Update: {
          broker_id?: string | null
          created_at?: string
          created_by?: string | null
          handled_at?: string | null
          handled_by?: string | null
          id?: string
          kind?: string
          note?: string | null
          phone?: string | null
          price?: number
          property_id?: string | null
          scheduled_for?: string | null
          status?: string
          task_no?: never
          team_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_tasks_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_tasks_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          audience: string
          code: string
          created_at: string
          excel_import: boolean
          featured_slots: number
          features: string[]
          home_banner: boolean
          id: string
          is_active: boolean
          listing_days: number | null
          max_projects: number | null
          max_properties: number
          max_staff: number | null
          monthly_price: number
          name: string
          pin_days: number
          posts_per_month: number
          sort_order: number
          spotlights_per_month: number
          stats_level: string
          support_level: string
          tier: number | null
          trial_days: number
          verified_badge: boolean
          videos_per_month: number
          whatsapp_broadcast: boolean
          yearly_price: number
        }
        ComputedFields: never
        Insert: {
          audience?: string
          code: string
          created_at?: string
          excel_import?: boolean
          featured_slots?: number
          features?: string[]
          home_banner?: boolean
          id?: string
          is_active?: boolean
          listing_days?: number | null
          max_projects?: number | null
          max_properties?: number
          max_staff?: number | null
          monthly_price?: number
          name: string
          pin_days?: number
          posts_per_month?: number
          sort_order?: number
          spotlights_per_month?: number
          stats_level?: string
          support_level?: string
          tier?: number | null
          trial_days?: number
          verified_badge?: boolean
          videos_per_month?: number
          whatsapp_broadcast?: boolean
          yearly_price?: number
        }
        Update: {
          audience?: string
          code?: string
          created_at?: string
          excel_import?: boolean
          featured_slots?: number
          features?: string[]
          home_banner?: boolean
          id?: string
          is_active?: boolean
          listing_days?: number | null
          max_projects?: number | null
          max_properties?: number
          max_staff?: number | null
          monthly_price?: number
          name?: string
          pin_days?: number
          posts_per_month?: number
          sort_order?: number
          spotlights_per_month?: number
          stats_level?: string
          support_level?: string
          tier?: number | null
          trial_days?: number
          verified_badge?: boolean
          videos_per_month?: number
          whatsapp_broadcast?: boolean
          yearly_price?: number
        }
        Relationships: []
      }
      project_unit_history: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          new_price: number | null
          new_status: string | null
          old_price: number | null
          old_status: string | null
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price?: number | null
          new_status?: string | null
          old_price?: number | null
          old_status?: string | null
          unit_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_price?: number | null
          new_status?: string | null
          old_price?: number | null
          old_status?: string | null
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_unit_history_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "project_units"
            referencedColumns: ["id"]
          },
        ]
      }
      project_units: {
        Row: {
          baths: number | null
          code: string | null
          created_at: string
          floor: string | null
          id: string
          notes: string | null
          price: number | null
          project_id: string
          rooms: number | null
          size: number
          status: string
          unit_no: number
          unit_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          baths?: number | null
          code?: string | null
          created_at?: string
          floor?: string | null
          id?: string
          notes?: string | null
          price?: number | null
          project_id: string
          rooms?: number | null
          size?: number
          status?: string
          unit_no?: number
          unit_type: string
          updated_at?: string
        }
        Update: {
          baths?: number | null
          code?: string | null
          created_at?: string
          floor?: string | null
          id?: string
          notes?: string | null
          price?: number | null
          project_id?: string
          rooms?: number | null
          size?: number
          status?: string
          unit_no?: number
          unit_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_units_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          address: string | null
          amenities: string[]
          area: string
          city: string
          co_broke_share: number | null
          created_at: string
          delivery_date: string | null
          description: string | null
          developer_id: string
          id: string
          images: string[]
          is_featured: boolean
          lat: number | null
          lng: number | null
          name: string
          payment_plans: string | null
          review_note: string | null
          review_status: Database["public"]["Enums"]["review_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          amenities?: string[]
          area: string
          city: string
          co_broke_share?: number | null
          created_at?: string
          delivery_date?: string | null
          description?: string | null
          developer_id: string
          id?: string
          images?: string[]
          is_featured?: boolean
          lat?: number | null
          lng?: number | null
          name: string
          payment_plans?: string | null
          review_note?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          updated_at?: string
        }
        Update: {
          address?: string | null
          amenities?: string[]
          area?: string
          city?: string
          co_broke_share?: number | null
          created_at?: string
          delivery_date?: string | null
          description?: string | null
          developer_id?: string
          id?: string
          images?: string[]
          is_featured?: boolean
          lat?: number | null
          lng?: number | null
          name?: string
          payment_plans?: string | null
          review_note?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_developer_id_fkey"
            columns: ["developer_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      properties: {
        Row: {
          activity_id: string | null
          address: string | null
          area: string
          asg_contract_price: number | null
          asg_delivery: string | null
          asg_dev_approval: string | null
          asg_developer: string | null
          asg_doc_checked_at: string | null
          asg_fee: number | null
          asg_fee_kind: string | null
          asg_monthly: number | null
          asg_months: number | null
          asg_paid: number | null
          asg_project_id: string | null
          asg_remaining: number | null
          availability: string
          availability_at: string | null
          available_from: string | null
          available_to: string | null
          baths: number | null
          broker_id: string | null
          built_size: number | null
          category: string
          city: string
          co_broke_share: number | null
          compound_id: string | null
          confirmed_at: string
          created_at: string
          deposit: number | null
          description: string | null
          down_payment: number | null
          featured_until: string | null
          finishing: string | null
          floor: string | null
          furnished: string | null
          guests: number | null
          hidden_by_plan: boolean
          highlight_reason: string | null
          highlight_requested_at: string | null
          highlight_yield: number | null
          id: string
          image_url: string | null
          images: string[]
          installment_note: string | null
          installment_years: number | null
          is_assignment: boolean
          is_demo: boolean
          is_featured: boolean
          is_highlight: boolean
          land_size: number | null
          lat: number | null
          listed_until: string | null
          listing_no: number
          listing_notice: number
          lng: number | null
          mall_id: string | null
          min_months: number | null
          monthly_installment: number | null
          owner_lead_id: string | null
          payment_method: string | null
          price: number
          price_month: number | null
          price_night: number | null
          price_season: number | null
          price_unit: string | null
          price_week: number | null
          review_note: string | null
          review_status: Database["public"]["Enums"]["review_status"]
          rooms: number | null
          size: number
          source_url: string | null
          stale_hidden_at: string | null
          stale_notified_at: string | null
          status: string
          title: string
          type: string
          unit_no: string | null
          updated_at: string
          verified_at: string | null
          verified_note: string | null
          video_urls: string[]
          zone_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity_id?: string | null
          address?: string | null
          area: string
          asg_contract_price?: number | null
          asg_delivery?: string | null
          asg_dev_approval?: string | null
          asg_developer?: string | null
          asg_doc_checked_at?: string | null
          asg_fee?: number | null
          asg_fee_kind?: string | null
          asg_monthly?: number | null
          asg_months?: number | null
          asg_paid?: number | null
          asg_project_id?: string | null
          asg_remaining?: number | null
          availability?: string
          availability_at?: string | null
          available_from?: string | null
          available_to?: string | null
          baths?: number | null
          broker_id?: string | null
          built_size?: number | null
          category?: string
          city?: string
          co_broke_share?: number | null
          compound_id?: string | null
          confirmed_at?: string
          created_at?: string
          deposit?: number | null
          description?: string | null
          down_payment?: number | null
          featured_until?: string | null
          finishing?: string | null
          floor?: string | null
          furnished?: string | null
          guests?: number | null
          hidden_by_plan?: boolean
          highlight_reason?: string | null
          highlight_requested_at?: string | null
          highlight_yield?: number | null
          id?: string
          image_url?: string | null
          images?: string[]
          installment_note?: string | null
          installment_years?: number | null
          is_assignment?: boolean
          is_demo?: boolean
          is_featured?: boolean
          is_highlight?: boolean
          land_size?: number | null
          lat?: number | null
          listed_until?: string | null
          listing_no?: number
          listing_notice?: number
          lng?: number | null
          mall_id?: string | null
          min_months?: number | null
          monthly_installment?: number | null
          owner_lead_id?: string | null
          payment_method?: string | null
          price: number
          price_month?: number | null
          price_night?: number | null
          price_season?: number | null
          price_unit?: string | null
          price_week?: number | null
          review_note?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          rooms?: number | null
          size?: number
          source_url?: string | null
          stale_hidden_at?: string | null
          stale_notified_at?: string | null
          status: string
          title: string
          type: string
          unit_no?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_note?: string | null
          video_urls?: string[]
          zone_id?: string | null
        }
        Update: {
          activity_id?: string | null
          address?: string | null
          area?: string
          asg_contract_price?: number | null
          asg_delivery?: string | null
          asg_dev_approval?: string | null
          asg_developer?: string | null
          asg_doc_checked_at?: string | null
          asg_fee?: number | null
          asg_fee_kind?: string | null
          asg_monthly?: number | null
          asg_months?: number | null
          asg_paid?: number | null
          asg_project_id?: string | null
          asg_remaining?: number | null
          availability?: string
          availability_at?: string | null
          available_from?: string | null
          available_to?: string | null
          baths?: number | null
          broker_id?: string | null
          built_size?: number | null
          category?: string
          city?: string
          co_broke_share?: number | null
          compound_id?: string | null
          confirmed_at?: string
          created_at?: string
          deposit?: number | null
          description?: string | null
          down_payment?: number | null
          featured_until?: string | null
          finishing?: string | null
          floor?: string | null
          furnished?: string | null
          guests?: number | null
          hidden_by_plan?: boolean
          highlight_reason?: string | null
          highlight_requested_at?: string | null
          highlight_yield?: number | null
          id?: string
          image_url?: string | null
          images?: string[]
          installment_note?: string | null
          installment_years?: number | null
          is_assignment?: boolean
          is_demo?: boolean
          is_featured?: boolean
          is_highlight?: boolean
          land_size?: number | null
          lat?: number | null
          listed_until?: string | null
          listing_no?: number
          listing_notice?: number
          lng?: number | null
          mall_id?: string | null
          min_months?: number | null
          monthly_installment?: number | null
          owner_lead_id?: string | null
          payment_method?: string | null
          price?: number
          price_month?: number | null
          price_night?: number | null
          price_season?: number | null
          price_unit?: string | null
          price_week?: number | null
          review_note?: string | null
          review_status?: Database["public"]["Enums"]["review_status"]
          rooms?: number | null
          size?: number
          source_url?: string | null
          stale_hidden_at?: string | null
          stale_notified_at?: string | null
          status?: string
          title?: string
          type?: string
          unit_no?: string | null
          updated_at?: string
          verified_at?: string | null
          verified_note?: string | null
          video_urls?: string[]
          zone_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "properties_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "industrial_activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_asg_project_id_fkey"
            columns: ["asg_project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_compound_id_fkey"
            columns: ["compound_id"]
            isOneToOne: false
            referencedRelation: "compounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_mall_id_fkey"
            columns: ["mall_id"]
            isOneToOne: false
            referencedRelation: "malls"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_owner_lead_id_fkey"
            columns: ["owner_lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "properties_zone_id_fkey"
            columns: ["zone_id"]
            isOneToOne: false
            referencedRelation: "industrial_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      property_assignment_docs: {
        Row: {
          created_at: string
          id: string
          path: string
          property_id: string
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          path: string
          property_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          path?: string
          property_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "property_assignment_docs_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      push_config: {
        Row: {
          id: number
          secret: string
          site_url: string
          updated_at: string
          vapid_private: Json | null
          vapid_public: string | null
          vapid_subject: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          secret: string
          site_url?: string
          updated_at?: string
          vapid_private?: Json | null
          vapid_public?: string | null
          vapid_subject?: string
        }
        Update: {
          id?: number
          secret?: string
          site_url?: string
          updated_at?: string
          vapid_private?: Json | null
          vapid_public?: string | null
          vapid_subject?: string
        }
        Relationships: []
      }
      push_devices: {
        Row: {
          app_version: string | null
          created_at: string
          failed_count: number
          id: string
          last_used_at: string | null
          platform: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          created_at?: string
          failed_count?: number
          id?: string
          last_used_at?: string | null
          platform: string
          token: string
          user_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          failed_count?: number
          id?: string
          last_used_at?: string | null
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          failed_count: number
          id: string
          last_used_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          failed_count?: number
          id?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          failed_count?: number
          id?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      referral_payouts: {
        Row: {
          amount: number | null
          confirmed_at: string | null
          created_at: string
          deal_id: string
          id: string
          note: string | null
          paid_at: string | null
          paid_by: string | null
          referral_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          confirmed_at?: string | null
          created_at?: string
          deal_id: string
          id?: string
          note?: string | null
          paid_at?: string | null
          paid_by?: string | null
          referral_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number | null
          confirmed_at?: string | null
          created_at?: string
          deal_id?: string
          id?: string
          note?: string | null
          paid_at?: string | null
          paid_by?: string | null
          referral_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_payouts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: true
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referral_payouts_referral_id_fkey"
            columns: ["referral_id"]
            isOneToOne: false
            referencedRelation: "referrals"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          compound_id: string | null
          created_at: string
          created_by: string | null
          customer_name: string
          customer_phone: string
          decline_reason: string | null
          id: string
          lead_id: string | null
          note: string | null
          owner_id: string | null
          project_id: string | null
          property_id: string | null
          protected_until: string | null
          referral_no: number
          referrer_id: string
          respond_by: string
          responded_at: string | null
          responded_by: string | null
          share_pct: number
          status: string
          target_kind: string
          target_title: string
        }
        ComputedFields: never
        Insert: {
          compound_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_name: string
          customer_phone: string
          decline_reason?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          owner_id?: string | null
          project_id?: string | null
          property_id?: string | null
          protected_until?: string | null
          referral_no?: never
          referrer_id: string
          respond_by?: string
          responded_at?: string | null
          responded_by?: string | null
          share_pct: number
          status?: string
          target_kind: string
          target_title: string
        }
        Update: {
          compound_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string
          customer_phone?: string
          decline_reason?: string | null
          id?: string
          lead_id?: string | null
          note?: string | null
          owner_id?: string | null
          project_id?: string | null
          property_id?: string | null
          protected_until?: string | null
          referral_no?: never
          referrer_id?: string
          respond_by?: string
          responded_at?: string | null
          responded_by?: string | null
          share_pct?: number
          status?: string
          target_kind?: string
          target_title?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_compound_id_fkey"
            columns: ["compound_id"]
            isOneToOne: false
            referencedRelation: "compounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_id_fkey"
            columns: ["referrer_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
        ]
      }
      routing_rules: {
        Row: {
          areas: string[] | null
          broker_ids: string[]
          created_at: string
          id: string
          is_active: boolean
          kinds: string[] | null
          name: string
          priority: number
          property_types: string[] | null
          sources: string[] | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          areas?: string[] | null
          broker_ids: string[]
          created_at?: string
          id?: string
          is_active?: boolean
          kinds?: string[] | null
          name: string
          priority?: number
          property_types?: string[] | null
          sources?: string[] | null
          updated_at?: string
        }
        Update: {
          areas?: string[] | null
          broker_ids?: string[]
          created_at?: string
          id?: string
          is_active?: boolean
          kinds?: string[] | null
          name?: string
          priority?: number
          property_types?: string[] | null
          sources?: string[] | null
          updated_at?: string
        }
        Relationships: []
      }
      saved_searches: {
        Row: {
          area: string | null
          city: string | null
          created_at: string
          id: string
          label: string | null
          notify: boolean
          price_max: number | null
          price_min: number | null
          status: string | null
          types: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          city?: string | null
          created_at?: string
          id?: string
          label?: string | null
          notify?: boolean
          price_max?: number | null
          price_min?: number | null
          status?: string | null
          types?: string[]
          user_id?: string
        }
        Update: {
          area?: string | null
          city?: string | null
          created_at?: string
          id?: string
          label?: string | null
          notify?: boolean
          price_max?: number | null
          price_min?: number | null
          status?: string | null
          types?: string[]
          user_id?: string
        }
        Relationships: []
      }
      service_plans: {
        Row: {
          code: string
          created_at: string
          features: string[]
          id: string
          is_active: boolean
          max_photos: number
          monthly_price: number | null
          monthly_requests: number | null
          name: string
          priority: number
          sort_order: number
          yearly_price: number | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          features?: string[]
          id?: string
          is_active?: boolean
          max_photos?: number
          monthly_price?: number | null
          monthly_requests?: number | null
          name: string
          priority?: number
          sort_order?: number
          yearly_price?: number | null
        }
        Update: {
          code?: string
          created_at?: string
          features?: string[]
          id?: string
          is_active?: boolean
          max_photos?: number
          monthly_price?: number | null
          monthly_requests?: number | null
          name?: string
          priority?: number
          sort_order?: number
          yearly_price?: number | null
        }
        Relationships: []
      }
      service_provider_photos: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          provider_id: string
          sort_order: number
          url: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          provider_id: string
          sort_order?: number
          url: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          provider_id?: string
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_provider_photos_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      service_providers: {
        Row: {
          areas: string[]
          bio: string | null
          category: string
          contact_person: string | null
          created_at: string
          id: string
          kind: string
          name: string
          phone: string
          photo_url: string | null
          plan_ends_at: string | null
          plan_id: string | null
          review_note: string | null
          specialty: string | null
          status: string
          updated_at: string
          user_id: string | null
          verified: boolean
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          areas?: string[]
          bio?: string | null
          category: string
          contact_person?: string | null
          created_at?: string
          id?: string
          kind?: string
          name: string
          phone: string
          photo_url?: string | null
          plan_ends_at?: string | null
          plan_id?: string | null
          review_note?: string | null
          specialty?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          verified?: boolean
          whatsapp?: string | null
        }
        Update: {
          areas?: string[]
          bio?: string | null
          category?: string
          contact_person?: string | null
          created_at?: string
          id?: string
          kind?: string
          name?: string
          phone?: string
          photo_url?: string | null
          plan_ends_at?: string | null
          plan_id?: string | null
          review_note?: string | null
          specialty?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          verified?: boolean
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_providers_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "service_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      service_request_events: {
        Row: {
          actor_label: string
          created_at: string
          id: string
          kind: string
          new_value: string | null
          old_value: string | null
          request_id: string
        }
        ComputedFields: never
        Insert: {
          actor_label: string
          created_at?: string
          id?: string
          kind: string
          new_value?: string | null
          old_value?: string | null
          request_id: string
        }
        Update: {
          actor_label?: string
          created_at?: string
          id?: string
          kind?: string
          new_value?: string | null
          old_value?: string | null
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_request_events_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_requests: {
        Row: {
          accepted_at: string | null
          admin_notes: string | null
          agreed_price: number | null
          area: string | null
          assigned_provider_id: string | null
          category: string
          created_at: string
          customer_id: string | null
          declined_provider_ids: string[]
          details: string | null
          done_at: string | null
          id: string
          name: string
          needs_manual: boolean
          notes: string | null
          offer_expires_at: string | null
          offer_provider_id: string | null
          offered_at: string | null
          phone: string
          request_no: number
          scheduled_for: string | null
          source: string
          status: string
          target_provider_id: string | null
          updated_at: string
          work_stage: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          admin_notes?: string | null
          agreed_price?: number | null
          area?: string | null
          assigned_provider_id?: string | null
          category: string
          created_at?: string
          customer_id?: string | null
          declined_provider_ids?: string[]
          details?: string | null
          done_at?: string | null
          id?: string
          name: string
          needs_manual?: boolean
          notes?: string | null
          offer_expires_at?: string | null
          offer_provider_id?: string | null
          offered_at?: string | null
          phone: string
          request_no?: never
          scheduled_for?: string | null
          source?: string
          status?: string
          target_provider_id?: string | null
          updated_at?: string
          work_stage?: string | null
        }
        Update: {
          accepted_at?: string | null
          admin_notes?: string | null
          agreed_price?: number | null
          area?: string | null
          assigned_provider_id?: string | null
          category?: string
          created_at?: string
          customer_id?: string | null
          declined_provider_ids?: string[]
          details?: string | null
          done_at?: string | null
          id?: string
          name?: string
          needs_manual?: boolean
          notes?: string | null
          offer_expires_at?: string | null
          offer_provider_id?: string | null
          offered_at?: string | null
          phone?: string
          request_no?: never
          scheduled_for?: string | null
          source?: string
          status?: string
          target_provider_id?: string | null
          updated_at?: string
          work_stage?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_requests_assigned_provider_id_fkey"
            columns: ["assigned_provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_offer_provider_id_fkey"
            columns: ["offer_provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_requests_target_provider_id_fkey"
            columns: ["target_provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      service_reviews: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          customer_name: string
          hidden: boolean
          id: string
          provider_id: string
          replied_at: string | null
          reply: string | null
          request_id: string
          stars: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          customer_name: string
          hidden?: boolean
          id?: string
          provider_id: string
          replied_at?: string | null
          reply?: string | null
          request_id: string
          stars: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          customer_name?: string
          hidden?: boolean
          id?: string
          provider_id?: string
          replied_at?: string | null
          reply?: string | null
          request_id?: string
          stars?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_reviews_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_reviews_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: true
            referencedRelation: "service_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      service_subscriptions: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          note: string | null
          plan_id: string
          provider_id: string
          reminded_at: string | null
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          note?: string | null
          plan_id: string
          provider_id: string
          reminded_at?: string | null
          starts_at?: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          note?: string | null
          plan_id?: string
          provider_id?: string
          reminded_at?: string | null
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "service_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_subscriptions_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "service_providers"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_alerts: {
        Row: {
          created_at: string
          kind: string
          phone: string
          request_id: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          kind: string
          phone: string
          request_id: string
          unit_id: string
        }
        Update: {
          created_at?: string
          kind?: string
          phone?: string
          request_id?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_alerts_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "shared_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_alerts_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "shared_units"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_open_notified: {
        Row: {
          notified_at: string
          phone: string
        }
        ComputedFields: never
        Insert: {
          notified_at?: string
          phone: string
        }
        Update: {
          notified_at?: string
          phone?: string
        }
        Relationships: []
      }
      shared_rent_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          method: string | null
          months: number
          paid_until: string
          resident_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string | null
          months: number
          paid_until: string
          resident_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: string | null
          months?: number
          paid_until?: string
          resident_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_rent_payments_resident_id_fkey"
            columns: ["resident_id"]
            isOneToOne: false
            referencedRelation: "shared_residents"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_request_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          request_id: string
          sender: string
          sender_id: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          request_id: string
          sender: string
          sender_id?: string | null
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          request_id?: string
          sender?: string
          sender_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shared_request_messages_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "shared_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_requests: {
        Row: {
          admin_notes: string | null
          budget: number | null
          created_at: string
          customer_id: string | null
          gender: string | null
          id: string
          move_in: string | null
          name: string
          near: string | null
          owner_id: string | null
          owner_reminded_at: string | null
          owner_replied_at: string | null
          owner_stage: string | null
          people: number | null
          phone: string
          request_no: number
          shift: string | null
          stage: string
          stay: string | null
          unit_id: string | null
          updated_at: string
          who: string
          workplace: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          budget?: number | null
          created_at?: string
          customer_id?: string | null
          gender?: string | null
          id?: string
          move_in?: string | null
          name: string
          near?: string | null
          owner_id?: string | null
          owner_reminded_at?: string | null
          owner_replied_at?: string | null
          owner_stage?: string | null
          people?: number | null
          phone: string
          request_no?: never
          shift?: string | null
          stage?: string
          stay?: string | null
          unit_id?: string | null
          updated_at?: string
          who?: string
          workplace?: string | null
        }
        Update: {
          admin_notes?: string | null
          budget?: number | null
          created_at?: string
          customer_id?: string | null
          gender?: string | null
          id?: string
          move_in?: string | null
          name?: string
          near?: string | null
          owner_id?: string | null
          owner_reminded_at?: string | null
          owner_replied_at?: string | null
          owner_stage?: string | null
          people?: number | null
          phone?: string
          request_no?: never
          shift?: string | null
          stage?: string
          stay?: string | null
          unit_id?: string | null
          updated_at?: string
          who?: string
          workplace?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shared_requests_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "shared_units"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_residents: {
        Row: {
          created_at: string
          id: string
          left_on: string | null
          monthly_rent: number
          name: string
          paid_until: string | null
          phone: string | null
          place_label: string | null
          request_id: string | null
          starts_on: string
          unit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          left_on?: string | null
          monthly_rent: number
          name: string
          paid_until?: string | null
          phone?: string | null
          place_label?: string | null
          request_id?: string | null
          starts_on?: string
          unit_id: string
        }
        Update: {
          created_at?: string
          id?: string
          left_on?: string | null
          monthly_rent?: number
          name?: string
          paid_until?: string | null
          phone?: string | null
          place_label?: string | null
          request_id?: string | null
          starts_on?: string
          unit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_residents_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "shared_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shared_residents_unit_id_fkey"
            columns: ["unit_id"]
            isOneToOne: false
            referencedRelation: "shared_units"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_units: {
        Row: {
          address: string | null
          area: string | null
          created_at: string
          deposit: number | null
          description: string | null
          featured_until: string | null
          free_places: number | null
          gender: string
          id: string
          includes: string[]
          is_active: boolean
          kind: string
          monthly_price: number
          near: string | null
          owner_id: string | null
          owner_name: string | null
          owner_phone: string | null
          photos: string[]
          reject_reason: string | null
          review_status: string
          title: string
          total_places: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          area?: string | null
          created_at?: string
          deposit?: number | null
          description?: string | null
          featured_until?: string | null
          free_places?: number | null
          gender: string
          id?: string
          includes?: string[]
          is_active?: boolean
          kind?: string
          monthly_price: number
          near?: string | null
          owner_id?: string | null
          owner_name?: string | null
          owner_phone?: string | null
          photos?: string[]
          reject_reason?: string | null
          review_status?: string
          title: string
          total_places?: number
          updated_at?: string
        }
        Update: {
          address?: string | null
          area?: string | null
          created_at?: string
          deposit?: number | null
          description?: string | null
          featured_until?: string | null
          free_places?: number | null
          gender?: string
          id?: string
          includes?: string[]
          is_active?: boolean
          kind?: string
          monthly_price?: number
          near?: string | null
          owner_id?: string | null
          owner_name?: string | null
          owner_phone?: string | null
          photos?: string[]
          reject_reason?: string | null
          review_status?: string
          title?: string
          total_places?: number
          updated_at?: string
        }
        Relationships: []
      }
      site_news: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          sort_order: number
          text_ar: string
          text_en: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          text_ar: string
          text_en?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          sort_order?: number
          text_ar?: string
          text_en?: string | null
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          attempts: number
          caption: string | null
          card_url: string | null
          created_at: string
          error: string | null
          group_id: string | null
          group_type: string | null
          id: string
          instant: boolean
          kind: string
          label: string | null
          next_attempt_at: string
          posted_at: string | null
          property_id: string | null
          results: NonNullable<Json>
          scheduled_for: string | null
          status: string
          unit_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          caption?: string | null
          card_url?: string | null
          created_at?: string
          error?: string | null
          group_id?: string | null
          group_type?: string | null
          id?: string
          instant?: boolean
          kind?: string
          label?: string | null
          next_attempt_at?: string
          posted_at?: string | null
          property_id?: string | null
          results?: NonNullable<Json>
          scheduled_for?: string | null
          status?: string
          unit_id?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          caption?: string | null
          card_url?: string | null
          created_at?: string
          error?: string | null
          group_id?: string | null
          group_type?: string | null
          id?: string
          instant?: boolean
          kind?: string
          label?: string | null
          next_attempt_at?: string
          posted_at?: string | null
          property_id?: string | null
          results?: NonNullable<Json>
          scheduled_for?: string | null
          status?: string
          unit_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_permissions: {
        Row: {
          perms: NonNullable<Json>
          updated_at: string
          updated_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          perms?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          user_id: string
        }
        Update: {
          perms?: NonNullable<Json>
          updated_at?: string
          updated_by?: string | null
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          amount: number | null
          broker_id: string
          created_at: string
          ends_at: string | null
          id: string
          months: number | null
          paid_amount: number
          paid_at: string | null
          payment_id: string | null
          payment_method: string | null
          payment_note: string | null
          plan_id: string
          provider: string | null
          provider_ref: string | null
          reminded_1d_at: string | null
          reminded_7d_at: string | null
          starts_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          broker_id: string
          created_at?: string
          ends_at?: string | null
          id?: string
          months?: number | null
          paid_amount?: number
          paid_at?: string | null
          payment_id?: string | null
          payment_method?: string | null
          payment_note?: string | null
          plan_id: string
          provider?: string | null
          provider_ref?: string | null
          reminded_1d_at?: string | null
          reminded_7d_at?: string | null
          starts_at?: string
          status?: string
        }
        Update: {
          amount?: number | null
          broker_id?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          months?: number | null
          paid_amount?: number
          paid_at?: string | null
          payment_id?: string | null
          payment_method?: string | null
          payment_note?: string | null
          plan_id?: string
          provider?: string | null
          provider_ref?: string | null
          reminded_1d_at?: string | null
          reminded_7d_at?: string | null
          starts_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string
          created_at: string
          created_by: string | null
          done_at: string | null
          done_by: string | null
          due_at: string | null
          id: string
          lead_id: string | null
          notes: string | null
          reminded_at: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          assigned_to: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          done_by?: string | null
          due_at?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          reminded_at?: string | null
          title: string
        }
        Update: {
          assigned_to?: string
          created_at?: string
          created_by?: string | null
          done_at?: string | null
          done_by?: string | null
          due_at?: string | null
          id?: string
          lead_id?: string | null
          notes?: string | null
          reminded_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      user_events: {
        Row: {
          created_at: string
          device: string
          event: string
          id: number
          item_id: string | null
          item_kind: string
          user_id: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device: string
          event: string
          id?: never
          item_id?: string | null
          item_kind: string
          user_id?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          device?: string
          event?: string
          id?: never
          item_id?: string | null
          item_kind?: string
          user_id?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      user_interest_profiles: {
        Row: {
          areas: NonNullable<Json>
          device: string | null
          events_30d: number
          finishing: NonNullable<Json>
          key: string
          kinds: NonNullable<Json>
          last_event_at: string | null
          pay: NonNullable<Json>
          price_high: number | null
          price_low: number | null
          purposes: NonNullable<Json>
          recent: NonNullable<Json>
          stage: string
          types: NonNullable<Json>
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          areas?: NonNullable<Json>
          device?: string | null
          events_30d?: number
          finishing?: NonNullable<Json>
          key: string
          kinds?: NonNullable<Json>
          last_event_at?: string | null
          pay?: NonNullable<Json>
          price_high?: number | null
          price_low?: number | null
          purposes?: NonNullable<Json>
          recent?: NonNullable<Json>
          stage?: string
          types?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          areas?: NonNullable<Json>
          device?: string | null
          events_30d?: number
          finishing?: NonNullable<Json>
          key?: string
          kinds?: NonNullable<Json>
          last_event_at?: string | null
          pay?: NonNullable<Json>
          price_high?: number | null
          price_low?: number | null
          purposes?: NonNullable<Json>
          recent?: NonNullable<Json>
          stage?: string
          types?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vaie_also: {
        Row: {
          item_id: string
          other_id: string
          rnk: number
          score: number
        }
        ComputedFields: never
        Insert: {
          item_id: string
          other_id: string
          rnk: number
          score: number
        }
        Update: {
          item_id?: string
          other_id?: string
          rnk?: number
          score?: number
        }
        Relationships: []
      }
      vaie_daily: {
        Row: {
          accepted: number
          bad: number
          bot: number
          day: string
          flood: number
          repeat: number
        }
        ComputedFields: never
        Insert: {
          accepted?: number
          bad?: number
          bot?: number
          day: string
          flood?: number
          repeat?: number
        }
        Update: {
          accepted?: number
          bad?: number
          bot?: number
          day?: string
          flood?: number
          repeat?: number
        }
        Relationships: []
      }
      vaie_notify_log: {
        Row: {
          id: number
          item_id: string
          kind: string
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          item_id: string
          kind: string
          sent_at?: string
          user_id: string
        }
        Update: {
          id?: never
          item_id?: string
          kind?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vaie_notify_queue: {
        Row: {
          created_at: string
          id: number
          item_id: string
          kind: string
          message: string
          title: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          item_id: string
          kind: string
          message: string
          title: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: never
          item_id?: string
          kind?: string
          message?: string
          title?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      vaie_optouts: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      vaie_popular: {
        Row: {
          item_id: string
          score: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          item_id: string
          score: number
          updated_at?: string
        }
        Update: {
          item_id?: string
          score?: number
          updated_at?: string
        }
        Relationships: []
      }
      vaie_state: {
        Row: {
          at: string | null
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          at?: string | null
          key: string
          updated_at?: string
        }
        Update: {
          at?: string | null
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      vaie_weight_versions: {
        Row: {
          created_at: string
          created_by: string | null
          id: number
          note: string | null
          weights: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          weights: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: never
          note?: string | null
          weights?: NonNullable<Json>
        }
        Relationships: []
      }
      valunivo_catalog: {
        Row: {
          hash: string
          kind: string
          parent_id: string | null
          ref_id: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          hash: string
          kind: string
          parent_id?: string | null
          ref_id: string
          sent_at?: string
        }
        Update: {
          hash?: string
          kind?: string
          parent_id?: string | null
          ref_id?: string
          sent_at?: string
        }
        Relationships: []
      }
      valunivo_config: {
        Row: {
          active: boolean
          id: number
          key: string | null
          pull_after: number
          pull_error: string | null
          pulled_at: string | null
          updated_at: string
          updated_by: string | null
          url: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id?: number
          key?: string | null
          pull_after?: number
          pull_error?: string | null
          pulled_at?: string | null
          updated_at?: string
          updated_by?: string | null
          url?: string
        }
        Update: {
          active?: boolean
          id?: number
          key?: string | null
          pull_after?: number
          pull_error?: string | null
          pulled_at?: string | null
          updated_at?: string
          updated_by?: string | null
          url?: string
        }
        Relationships: []
      }
      valunivo_hidden: {
        Row: {
          at: string
          property_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          property_id: string
        }
        Update: {
          at?: string
          property_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "valunivo_hidden_property_id_fkey"
            columns: ["property_id"]
            isOneToOne: true
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      valunivo_inbound: {
        Row: {
          at: string | null
          data: NonNullable<Json>
          id: number
          kind: string
          received_at: string
          ref: string
          result: string
          state: string | null
          target: string | null
          target_id: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string | null
          data?: NonNullable<Json>
          id: number
          kind: string
          received_at?: string
          ref: string
          result: string
          state?: string | null
          target?: string | null
          target_id?: string | null
        }
        Update: {
          at?: string | null
          data?: NonNullable<Json>
          id?: number
          kind?: string
          received_at?: string
          ref?: string
          result?: string
          state?: string | null
          target?: string | null
          target_id?: string | null
        }
        Relationships: []
      }
      valunivo_links: {
        Row: {
          va_id: string
          valunivo_id: string
        }
        ComputedFields: never
        Insert: {
          va_id: string
          valunivo_id: string
        }
        Update: {
          va_id?: string
          valunivo_id?: string
        }
        Relationships: []
      }
      valunivo_pulls: {
        Row: {
          after: number
          created_at: string
          request_id: number
        }
        ComputedFields: never
        Insert: {
          after: number
          created_at?: string
          request_id: number
        }
        Update: {
          after?: number
          created_at?: string
          request_id?: number
        }
        Relationships: []
      }
      valunivo_queue: {
        Row: {
          kind: string
          queued_at: string
          ref_id: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          queued_at?: string
          ref_id: string
        }
        Update: {
          kind?: string
          queued_at?: string
          ref_id?: string
        }
        Relationships: []
      }
      valunivo_sends: {
        Row: {
          alerted: boolean
          answer: string | null
          attempts: number
          checked_at: string | null
          created_at: string
          error: string | null
          http_status: number | null
          id: number
          kind: string
          label: string | null
          payload: NonNullable<Json>
          ref_id: string | null
          request_id: number | null
          sent_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          alerted?: boolean
          answer?: string | null
          attempts?: number
          checked_at?: string | null
          created_at?: string
          error?: string | null
          http_status?: number | null
          id?: never
          kind: string
          label?: string | null
          payload: NonNullable<Json>
          ref_id?: string | null
          request_id?: number | null
          sent_at?: string
          status?: string
        }
        Update: {
          alerted?: boolean
          answer?: string | null
          attempts?: number
          checked_at?: string | null
          created_at?: string
          error?: string | null
          http_status?: number | null
          id?: never
          kind?: string
          label?: string | null
          payload?: NonNullable<Json>
          ref_id?: string | null
          request_id?: number | null
          sent_at?: string
          status?: string
        }
        Relationships: []
      }
      wa_conversations: {
        Row: {
          bot_paused_until: string | null
          handoff_at: string | null
          id: string
          last_inbound_at: string | null
          last_message: string | null
          last_outbound_at: string | null
          lead_id: string | null
          name: string | null
          owner_alerted_at: string | null
          owner_assigned_at: string | null
          owner_broker_id: string | null
          owner_member_id: string | null
          owner_pool: string[] | null
          owner_property_id: string | null
          owner_replied_at: string | null
          owner_unit_id: string | null
          owner_unit_kind: string | null
          owner_unread: number
          phone: string
          unread: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bot_paused_until?: string | null
          handoff_at?: string | null
          id?: string
          last_inbound_at?: string | null
          last_message?: string | null
          last_outbound_at?: string | null
          lead_id?: string | null
          name?: string | null
          owner_alerted_at?: string | null
          owner_assigned_at?: string | null
          owner_broker_id?: string | null
          owner_member_id?: string | null
          owner_pool?: string[] | null
          owner_property_id?: string | null
          owner_replied_at?: string | null
          owner_unit_id?: string | null
          owner_unit_kind?: string | null
          owner_unread?: number
          phone: string
          unread?: number
          updated_at?: string
        }
        Update: {
          bot_paused_until?: string | null
          handoff_at?: string | null
          id?: string
          last_inbound_at?: string | null
          last_message?: string | null
          last_outbound_at?: string | null
          lead_id?: string | null
          name?: string | null
          owner_alerted_at?: string | null
          owner_assigned_at?: string | null
          owner_broker_id?: string | null
          owner_member_id?: string | null
          owner_pool?: string[] | null
          owner_property_id?: string | null
          owner_replied_at?: string | null
          owner_unit_id?: string | null
          owner_unit_kind?: string | null
          owner_unread?: number
          phone?: string
          unread?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "wa_conversations_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_conversations_owner_broker_id_fkey"
            columns: ["owner_broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_conversations_owner_member_id_fkey"
            columns: ["owner_member_id"]
            isOneToOne: false
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_conversations_owner_property_id_fkey"
            columns: ["owner_property_id"]
            isOneToOne: false
            referencedRelation: "properties"
            referencedColumns: ["id"]
          },
        ]
      }
      wa_messages: {
        Row: {
          body: string
          broker_id: string | null
          created_at: string
          direction: string
          id: string
          phone: string
          sender: string
          staff_id: string | null
          status: string | null
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          broker_id?: string | null
          created_at?: string
          direction: string
          id?: string
          phone: string
          sender: string
          staff_id?: string | null
          status?: string | null
          wa_message_id?: string | null
        }
        Update: {
          body?: string
          broker_id?: string | null
          created_at?: string
          direction?: string
          id?: string
          phone?: string
          sender?: string
          staff_id?: string | null
          status?: string | null
          wa_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wa_messages_broker_id_fkey"
            columns: ["broker_id"]
            isOneToOne: false
            referencedRelation: "brokers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wa_messages_phone_fkey"
            columns: ["phone"]
            isOneToOne: false
            referencedRelation: "wa_conversations"
            referencedColumns: ["phone"]
          },
        ]
      }
      wa_outbox: {
        Row: {
          created_at: string
          error: string | null
          id: string
          kind: string
          lead_id: string | null
          message: string
          message_id: string | null
          phone: string
          sent_at: string | null
          status: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          kind: string
          lead_id?: string | null
          message: string
          message_id?: string | null
          phone: string
          sent_at?: string | null
          status?: string
          title: string
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          kind?: string
          lead_id?: string | null
          message?: string
          message_id?: string | null
          phone?: string
          sent_at?: string | null
          status?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "wa_outbox_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_otps: {
        Row: {
          attempts: number
          code_hash: string
          confirmed_at: string | null
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          ip_hash: string | null
          phone: string
          ticket_hash: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          code_hash: string
          confirmed_at?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          ip_hash?: string | null
          phone: string
          ticket_hash?: string | null
        }
        Update: {
          attempts?: number
          code_hash?: string
          confirmed_at?: string | null
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          ip_hash?: string | null
          phone?: string
          ticket_hash?: string | null
        }
        Relationships: []
      }
      whatsapp_webhook_events: {
        Row: {
          created_at: string
          error_code: string | null
          error_title: string | null
          event_at: string | null
          event_key: string
          from_masked: string | null
          id: string
          kind: string
          message_type: string | null
          status: string | null
          wa_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_code?: string | null
          error_title?: string | null
          event_at?: string | null
          event_key: string
          from_masked?: string | null
          id?: string
          kind: string
          message_type?: string | null
          status?: string | null
          wa_message_id?: string | null
        }
        Update: {
          created_at?: string
          error_code?: string | null
          error_title?: string | null
          event_at?: string | null
          event_key?: string
          from_masked?: string | null
          id?: string
          kind?: string
          message_type?: string | null
          status?: string | null
          wa_message_id?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_referral: { Args: { _id: string }; Returns: string }
      accept_service_offer: { Args: { _req: string }; Returns: boolean }
      account_audience: { Args: { _type: string }; Returns: string }
      account_people: { Args: { _broker: string }; Returns: string[] }
      actor_label: { Args: Record<PropertyKey, never>; Returns: string }
      add_work_minutes: {
        Args: { _from: string; _mins: number }
        Returns: string
      }
      admin_accounts: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_type: string
          banned_until: string
          broker_active: boolean
          broker_id: string
          broker_name: string
          created_at: string
          email: string
          favorites: number
          full_name: string
          last_sign_in_at: string
          listings: number
          member_of: string
          owner_listings: number
          phone: string
          provider_id: string
          provider_name: string
          provider_status: string
          requests: number
          roles: string[]
          user_id: string
        }[]
      }
      admin_app_stats: { Args: { _days?: number }; Returns: Json }
      admin_brokers: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_until: string | null
          account_type: string
          address: string | null
          areas: string[]
          bio: string | null
          commercial_register: string | null
          contact_person: string | null
          created_at: string
          deleted_at: string | null
          email: string | null
          facebook: string | null
          id: string
          is_active: boolean
          is_demo: boolean
          name: string
          phone: string | null
          photo_url: string | null
          plan_badge: boolean
          plan_exempt: boolean
          plan_id: string | null
          rejected_at: string | null
          review_note: string | null
          show_contact: boolean
          slug: string
          specialty: string | null
          suspended_at: string | null
          updated_at: string
          user_id: string | null
          valunivo_sync: boolean
          whatsapp: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "brokers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_delete: {
        Args: { _id: string; _kind: string; _target?: string }
        Returns: string
      }
      admin_delete_broker: { Args: { _id: string }; Returns: string }
      admin_drop_property: { Args: { _id: string }; Returns: string }
      admin_exists: { Args: Record<PropertyKey, never>; Returns: boolean }
      admin_grant_plan: {
        Args: {
          _broker: string
          _months: number
          _note?: string
          _phone: string
          _plan: string
        }
        Returns: string
      }
      admin_handle_plan_request: {
        Args: { _activate: boolean; _id: string; _note?: string }
        Returns: string
      }
      admin_listing_stats: {
        Args: { _days?: number }
        Returns: {
          account: string
          broker_id: string
          contacts: number
          impressions: number
          leads: number
          listings: number
          views: number
        }[]
      }
      admin_opportunities: {
        Args: Record<PropertyKey, never>
        Returns: {
          activity: string
          area: string
          broker_id: string | null
          built_area: number | null
          city: string
          created_at: string
          deal_kind: string
          details: string | null
          expected_return: number | null
          id: string
          images: string[]
          investment_max: number | null
          investment_min: number | null
          is_featured: boolean
          kind: string
          land_area: number | null
          lat: number | null
          licenses: string | null
          lng: number | null
          location_note: string | null
          offered_share: number | null
          opp_no: number
          review_note: string | null
          review_status: string
          submitted_by: string | null
          teaser: string
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "investment_opportunities"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_plan_finance: {
        Args: Record<PropertyKey, never>
        Returns: {
          account_type: string
          amount: number
          ends_at: string
          holder: string
          id: string
          is_trial: boolean
          kind: string
          months: number
          paid_amount: number
          paid_at: string
          payment_method: string
          payment_note: string
          phone: string
          plan_name: string
          renew_amount: number
          starts_at: string
          status: string
        }[]
      }
      admin_record_plan_payment: {
        Args: {
          _amount: number
          _id: string
          _kind: string
          _method?: string
          _note?: string
          _paid: number
        }
        Returns: undefined
      }
      admin_record_shared_rent: {
        Args: {
          _amount: number
          _method?: string
          _months: number
          _resident: string
        }
        Returns: string
      }
      admin_set_wanted: {
        Args: { _lead: string; _note?: string; _show: boolean }
        Returns: undefined
      }
      admin_update_plan_task: {
        Args: { _day?: string; _id: string; _note?: string; _status: string }
        Returns: undefined
      }
      agreement_for:
        | {
            Args: { _broker: string; _on: string }
            Returns: {
              approved_at: string
              approved_by: string | null
              broker_id: string
              created_at: string
              deal_type: string
              effective_from: string
              effective_to: string | null
              fixed_amount: number | null
              id: string
              notes: string | null
              rate: number | null
            }
            SetofOptions: {
              from: "*"
              to: "company_agreements"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { _broker: string; _on: string; _type: string }
            Returns: {
              approved_at: string
              approved_by: string | null
              broker_id: string
              created_at: string
              deal_type: string
              effective_from: string
              effective_to: string | null
              fixed_amount: number | null
              id: string
              notes: string | null
              rate: number | null
            }
            SetofOptions: {
              from: "*"
              to: "company_agreements"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      assignable_users: {
        Args: Record<PropertyKey, never>
        Returns: {
          label: string
          user_id: string
        }[]
      }
      auth_user_id_by_phone: { Args: { _phone: string }; Returns: string }
      auth_user_ids_by_phone: { Args: { _phone: string }; Returns: string[] }
      book_spotlight: {
        Args: { _day: string; _property: string }
        Returns: string
      }
      broker_contacts: {
        Args: { _ids: string[] }
        Returns: {
          email: string
          id: string
          phone: string
          whatsapp: string
        }[]
      }
      broker_plan: {
        Args: { _broker: string }
        Returns: {
          audience: string
          code: string
          created_at: string
          excel_import: boolean
          featured_slots: number
          features: string[]
          home_banner: boolean
          id: string
          is_active: boolean
          listing_days: number | null
          max_projects: number | null
          max_properties: number
          max_staff: number | null
          monthly_price: number
          name: string
          pin_days: number
          posts_per_month: number
          sort_order: number
          spotlights_per_month: number
          stats_level: string
          support_level: string
          tier: number | null
          trial_days: number
          verified_badge: boolean
          videos_per_month: number
          whatsapp_broadcast: boolean
          yearly_price: number
        }
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      broker_unlimited: { Args: { _broker: string }; Returns: boolean }
      brokers_by_phone: {
        Args: { _phone: string }
        Returns: {
          account_type: string
          id: string
          is_active: boolean
          suspended: boolean
          user_id: string
        }[]
      }
      call_social_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      call_wa_dispatch: { Args: Record<PropertyKey, never>; Returns: undefined }
      can_answer_referral: { Args: { _owner: string }; Returns: boolean }
      can_edit_compound: { Args: { _compound: string }; Returns: boolean }
      can_read_investment_doc: { Args: { _folder: string }; Returns: boolean }
      can_route_company: { Args: { _company: string }; Returns: boolean }
      can_staff_compound: { Args: { _compound: string }; Returns: boolean }
      can_upload_investment_doc: { Args: { _folder: string }; Returns: boolean }
      cancel_referral: { Args: { _id: string }; Returns: boolean }
      claim_first_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      claim_routed_lead: { Args: { _lead: string }; Returns: boolean }
      co_broke_market: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          id: string
          image_url: string
          price: number
          seller_name: string
          share_pct: number
          target_kind: string
          title: string
        }[]
      }
      commission_amount: {
        Args: { _basis: number; _fixed: number; _rate: number }
        Returns: number
      }
      compound_role: { Args: { _compound: string }; Returns: string }
      confirm_listing: { Args: { _id: string }; Returns: string }
      confirm_referral_received: { Args: { _payout: string }; Returns: boolean }
      create_payment: {
        Args: {
          _days?: number
          _period?: string
          _plan?: string
          _property?: string
          _purpose: string
        }
        Returns: string
      }
      create_referral: {
        Args: {
          _kind: string
          _name: string
          _note?: string
          _phone: string
          _target: string
        }
        Returns: string
      }
      current_broker_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_developer_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_member_role: { Args: Record<PropertyKey, never>; Returns: string }
      decline_referral: {
        Args: { _id: string; _reason?: string }
        Returns: boolean
      }
      decline_service_offer: { Args: { _req: string }; Returns: boolean }
      delete_demo_data: { Args: Record<PropertyKey, never>; Returns: Json }
      delete_push_subscription: {
        Args: { _endpoint: string }
        Returns: undefined
      }
      demo_visible: { Args: Record<PropertyKey, never>; Returns: boolean }
      direct_block_state: {
        Args: { _thread: string }
        Returns: {
          blocked_by_me: boolean
          blocked_me: boolean
          can_block: boolean
        }[]
      }
      direct_folder_side: {
        Args: { _name: string; _upload?: boolean }
        Returns: string
      }
      direct_thread_side: { Args: { _thread: string }; Returns: string }
      floor_level: { Args: { _floor: string }; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_broker_account: { Args: { _user: string }; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      lead_alerts: {
        Args: Record<PropertyKey, never>
        Returns: {
          broker_name: string
          detail: string
          happened_at: string
          kind: string
          lead_id: string
          lead_name: string
          lead_no: number
        }[]
      }
      lead_chat_enabled: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      lead_chat_folder_side: {
        Args: { _name: string; _upload?: boolean }
        Returns: string
      }
      lead_chat_side: { Args: { _lead: string }; Returns: string }
      lead_message_recipients: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
          _sender_side: string
        }
        Returns: string[]
      }
      lead_referral: { Args: { _lead: string }; Returns: Json }
      lead_title: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string
      }
      lead_transferable: {
        Args: { _kind: string; _stage: string }
        Returns: boolean
      }
      link_my_device: { Args: { _device: string }; Returns: number }
      listing_days_for: {
        Args: { _broker: string; _owner_lead: string }
        Returns: number
      }
      listing_kind: { Args: { _status: string }; Returns: string }
      live_listings_of_broker: { Args: { _broker: string }; Returns: number }
      live_listings_of_phone: { Args: { _phone: string }; Returns: number }
      live_listings_of_phone_kind: {
        Args: { _kind: string; _phone: string }
        Returns: number
      }
      log_app_error: {
        Args: {
          _kind: string
          _message: string
          _path: string
          _stack: string
          _ua: string
        }
        Returns: undefined
      }
      log_compound: {
        Args: {
          _compound: string
          _kind: string
          _summary: string
          _unit: string
        }
        Returns: undefined
      }
      mark_direct_read: { Args: { _thread: string }; Returns: undefined }
      mark_lead_messages_read: { Args: { _lead: string }; Returns: undefined }
      mark_payment_failed: {
        Args: { _id: string; _reason: string }
        Returns: string
      }
      mark_payment_paid: {
        Args: { _amount: number; _id: string; _method?: string; _txn: string }
        Returns: string
      }
      mark_referral_paid: { Args: { _payout: string }; Returns: boolean }
      mask_contacts: {
        Args: { _body: string }
        Returns: Record<string, unknown>
      }
      member_user_id: { Args: { _member: string }; Returns: string }
      merge_location: { Args: { _from: string; _to: string }; Returns: number }
      meta_inbound_lead: {
        Args: {
          _ad: string
          _campaign: string
          _details: string
          _name: string
          _phone: string
          _platform: string
          _ref: string
        }
        Returns: string
      }
      my_account: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_until: string | null
          account_type: string
          address: string | null
          areas: string[]
          bio: string | null
          commercial_register: string | null
          contact_person: string | null
          created_at: string
          deleted_at: string | null
          email: string | null
          facebook: string | null
          id: string
          is_active: boolean
          is_demo: boolean
          name: string
          phone: string | null
          photo_url: string | null
          plan_badge: boolean
          plan_exempt: boolean
          plan_id: string | null
          rejected_at: string | null
          review_note: string | null
          show_contact: boolean
          slug: string
          specialty: string | null
          suspended_at: string | null
          updated_at: string
          user_id: string | null
          valunivo_sync: boolean
          whatsapp: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "brokers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      my_compounds: {
        Args: Record<PropertyKey, never>
        Returns: {
          compound_id: string
          role: string
        }[]
      }
      my_conversations: {
        Args: Record<PropertyKey, never>
        Returns: {
          closed: boolean
          last_at: string
          last_body: string
          last_side: string
          lead_id: string
          lead_no: number
          other_label: string
          side: string
          stage: string
          title: string
          unread: number
        }[]
      }
      my_direct_threads: {
        Args: Record<PropertyKey, never>
        Returns: {
          closed: boolean
          kind: string
          last_at: string
          last_body: string
          last_mine: boolean
          other_label: string
          other_slug: string
          side: string
          thread_id: string
          unread: number
        }[]
      }
      my_interest_profile: { Args: { _device?: string }; Returns: Json }
      my_listing_freshness: {
        Args: Record<PropertyKey, never>
        Returns: {
          confirmed_at: string
          id: string
          stale_hidden_at: string
        }[]
      }
      my_listing_plan: { Args: Record<PropertyKey, never>; Returns: Json }
      my_listing_stats: { Args: { _days?: number }; Returns: Json }
      my_member_id: { Args: Record<PropertyKey, never>; Returns: string }
      my_membership: {
        Args: Record<PropertyKey, never>
        Returns: {
          company_id: string
          member_name: string
          role: string
        }[]
      }
      my_opportunities: {
        Args: Record<PropertyKey, never>
        Returns: {
          activity: string
          area: string
          broker_id: string | null
          built_area: number | null
          city: string
          created_at: string
          deal_kind: string
          details: string | null
          expected_return: number | null
          id: string
          images: string[]
          investment_max: number | null
          investment_min: number | null
          is_featured: boolean
          kind: string
          land_area: number | null
          lat: number | null
          licenses: string | null
          lng: number | null
          location_note: string | null
          offered_share: number | null
          opp_no: number
          review_note: string | null
          review_status: string
          submitted_by: string | null
          teaser: string
          title: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "investment_opportunities"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      my_owner_listings: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          city: string
          created_at: string
          hidden_by_plan: boolean
          id: string
          image_url: string
          listed_until: string
          price: number
          review_status: string
          status: string
          title: string
          type: string
        }[]
      }
      my_perk_context: {
        Args: { _property: string }
        Returns: Record<string, unknown>
      }
      my_permissions: { Args: Record<PropertyKey, never>; Returns: Json }
      my_personalization: { Args: Record<PropertyKey, never>; Returns: boolean }
      my_phone: { Args: Record<PropertyKey, never>; Returns: string }
      my_plan_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      my_referral_payouts: {
        Args: Record<PropertyKey, never>
        Returns: {
          amount: number
          brokerage_total: number
          confirmed_at: string
          customer_name: string
          deal_no: number
          id: string
          other_name: string
          paid_at: string
          referral_no: number
          sale_value: number
          share_pct: number
          side: string
          status: string
          target_title: string
          va_commission: number
        }[]
      }
      my_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          budget: number
          created_at: string
          details: string
          id: string
          kind: string
          lead_no: number
          property_id: string
          property_title: string
          property_type: string
          purpose: string
          stage: string
          updated_at: string
        }[]
      }
      my_service_offers: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          category: string
          chosen: boolean
          created_at: string
          details: string
          id: string
          offer_expires_at: string
          request_no: number
        }[]
      }
      my_service_provider_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      my_service_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          category: string
          created_at: string
          details: string
          id: string
          provider_id: string
          provider_name: string
          request_no: number
          stars: number
          status: string
          waiting: boolean
        }[]
      }
      my_service_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      my_service_work: {
        Args: Record<PropertyKey, never>
        Returns: {
          agreed_price: number
          id: string
          scheduled_for: string
          work_stage: string
        }[]
      }
      my_shared_listing_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          budget: number
          created_at: string
          gender: string
          id: string
          last_sender: string
          messages: number
          move_in: string
          name: string
          near: string
          owner_stage: string
          people: number
          request_no: number
          shift: string
          stay: string
          unit_id: string
          unit_title: string
          who: string
          workplace: string
        }[]
      }
      my_shared_requests: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          near: string
          request_no: number
          stage: string
          unit_title: string
        }[]
      }
      my_shared_requests_v2: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          has_owner: boolean
          id: string
          last_sender: string
          messages: number
          near: string
          owner_stage: string
          request_no: number
          stage: string
          unit_title: string
        }[]
      }
      my_unread_messages: { Args: Record<PropertyKey, never>; Returns: number }
      next_transfer_company: {
        Args: {
          _lead: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string
      }
      normalize_phone: { Args: { _p: string }; Returns: string }
      note_location: {
        Args: { _area: string; _city: string; _source: string }
        Returns: undefined
      }
      notify_admins: {
        Args: {
          _except?: string
          _msg: string
          _related: string
          _title: string
          _type: string
          _url: string
        }
        Returns: undefined
      }
      notify_company: {
        Args: {
          _company: string
          _msg: string
          _related: string
          _title: string
          _type: string
          _url: string
        }
        Returns: undefined
      }
      notify_compound: {
        Args: {
          _compound: string
          _include_sales?: boolean
          _msg: string
          _title: string
          _type: string
          _url: string
        }
        Returns: undefined
      }
      notify_lead_people: {
        Args: {
          _lead: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
          _msg: string
          _title: string
        }
        Returns: undefined
      }
      notify_route: {
        Args: {
          _member: string
          _msg: string
          _pool: string[]
          _related: string
          _title: string
          _type: string
          _url: string
        }
        Returns: undefined
      }
      notify_team: {
        Args: {
          _msg: string
          _related: string
          _title: string
          _type: string
          _url: string
        }
        Returns: undefined
      }
      notify_user: {
        Args: {
          _msg: string
          _related: string
          _title: string
          _type: string
          _url: string
          _user: string
        }
        Returns: undefined
      }
      offer_service_request: {
        Args: { _first?: boolean; _req: string }
        Returns: string
      }
      opportunity_location: {
        Args: { _id: string }
        Returns: {
          lat: number
          lng: number
        }[]
      }
      opportunity_private: {
        Args: { _id: string }
        Returns: {
          details: string
          licenses: string
          location_note: string
        }[]
      }
      owned_company_id: { Args: Record<PropertyKey, never>; Returns: string }
      owner_access_until: { Args: { _phone: string }; Returns: string }
      owner_audience: { Args: { _kind: string }; Returns: string }
      owner_kind_access_until: {
        Args: { _kind: string; _phone: string }
        Returns: string
      }
      owner_kind_plan: {
        Args: { _kind: string; _phone: string }
        Returns: {
          audience: string
          code: string
          created_at: string
          excel_import: boolean
          featured_slots: number
          features: string[]
          home_banner: boolean
          id: string
          is_active: boolean
          listing_days: number | null
          max_projects: number | null
          max_properties: number
          max_staff: number | null
          monthly_price: number
          name: string
          pin_days: number
          posts_per_month: number
          sort_order: number
          spotlights_per_month: number
          stats_level: string
          support_level: string
          tier: number | null
          trial_days: number
          verified_badge: boolean
          videos_per_month: number
          whatsapp_broadcast: boolean
          yearly_price: number
        }
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      owner_kind_quota: {
        Args: { _kind: string; _phone: string }
        Returns: Json
      }
      owner_listing_quota: { Args: { _phone: string }; Returns: Json }
      owner_plan: {
        Args: { _phone: string }
        Returns: {
          audience: string
          code: string
          created_at: string
          excel_import: boolean
          featured_slots: number
          features: string[]
          home_banner: boolean
          id: string
          is_active: boolean
          listing_days: number | null
          max_projects: number | null
          max_properties: number
          max_staff: number | null
          monthly_price: number
          name: string
          pin_days: number
          posts_per_month: number
          sort_order: number
          spotlights_per_month: number
          stats_level: string
          support_level: string
          tier: number | null
          trial_days: number
          verified_badge: boolean
          videos_per_month: number
          whatsapp_broadcast: boolean
          yearly_price: number
        }
        SetofOptions: {
          from: "*"
          to: "plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      phone_user_id: { Args: { _phone: string }; Returns: string }
      pin_listing: { Args: { _property: string }; Returns: string }
      plan_price: { Args: { _months: number; _plan: string }; Returns: number }
      prepare_account_deletion: {
        Args: { _by?: string; _uid: string }
        Returns: string
      }
      price_index: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          city: string
          finishing: string
          floor_level: number
          kind: string
          mall_id: string
          month: string
          price_per_m2: number
          purpose: string
          samples: number
          unit_type: string
        }[]
      }
      property_route_scope: {
        Args: { _property: string }
        Returns: Record<string, unknown>
      }
      rate_service_request: {
        Args: { _comment?: string; _req: string; _stars: number }
        Returns: string
      }
      received_referrals: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          customer_name: string
          customer_phone: string
          decline_reason: string
          id: string
          lead_id: string
          note: string
          protected_until: string
          referral_no: number
          referrer_name: string
          respond_by: string
          share_pct: number
          status: string
          target_kind: string
          target_title: string
        }[]
      }
      referral_share_amount: { Args: { _deal: string }; Returns: number }
      referral_target: {
        Args: { _id: string; _kind: string }
        Returns: Record<string, unknown>
      }
      refresh_service_plan: { Args: { _provider: string }; Returns: undefined }
      register_push_device: {
        Args: { _app_version?: string; _platform: string; _token: string }
        Returns: string
      }
      renew_listing: { Args: { _property: string }; Returns: string }
      reply_service_review: {
        Args: { _reply: string; _review: string }
        Returns: boolean
      }
      report_content: {
        Args: {
          _kind: string
          _reason: string
          _target: string
          _title?: string
          _url?: string
        }
        Returns: undefined
      }
      report_direct_message: {
        Args: { _message: string; _reason: string }
        Returns: undefined
      }
      report_lead_message: {
        Args: { _message: string; _reason: string }
        Returns: undefined
      }
      request_listing_plan: {
        Args: { _months?: number; _plan: string }
        Returns: string
      }
      request_plan_task: {
        Args: { _kind: string; _note?: string; _property: string }
        Returns: string
      }
      request_service_plan: { Args: { _plan: string }; Returns: boolean }
      reroute_service_request: { Args: { _req: string }; Returns: string }
      resolve_content_report: {
        Args: { _note?: string; _report: string }
        Returns: undefined
      }
      review_account_verification: {
        Args: { _approve: boolean; _id: string; _note?: string }
        Returns: undefined
      }
      revoke_account_verification: {
        Args: { _broker: string; _note: string }
        Returns: undefined
      }
      route_pick: {
        Args: { _company: string; _id: string; _kind: string }
        Returns: Record<string, unknown>
      }
      run_app_metrics_cleanup: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      run_lead_transfers: { Args: Record<PropertyKey, never>; Returns: Json }
      run_listing_expiry: { Args: Record<PropertyKey, never>; Returns: Json }
      run_referrals: { Args: Record<PropertyKey, never>; Returns: number }
      run_reminders: { Args: Record<PropertyKey, never>; Returns: Json }
      run_response_alerts: { Args: Record<PropertyKey, never>; Returns: Json }
      run_scheduled_jobs: { Args: Record<PropertyKey, never>; Returns: Json }
      run_service_offers: { Args: Record<PropertyKey, never>; Returns: number }
      run_service_subscriptions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      run_shared_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      run_stale_listings: { Args: Record<PropertyKey, never>; Returns: number }
      run_subscription_expiry: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      save_push_subscription: {
        Args: {
          _auth: string
          _endpoint: string
          _p256dh: string
          _ua?: string
        }
        Returns: string
      }
      send_direct_message: {
        Args: {
          _attachment_name?: string
          _attachment_path?: string
          _attachment_type?: string
          _body: string
          _thread: string
        }
        Returns: string
      }
      send_lead_message: {
        Args: {
          _attachment_name?: string
          _attachment_path?: string
          _attachment_type?: string
          _body: string
          _lead: string
        }
        Returns: string
      }
      sent_referrals: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          customer_name: string
          customer_phone: string
          deal_status: string
          decline_reason: string
          id: string
          protected_until: string
          referral_no: number
          respond_by: string
          seller_name: string
          share_pct: number
          stage: string
          status: string
          target_kind: string
          target_title: string
        }[]
      }
      service_directory: {
        Args: { _area?: string; _category?: string; _kind?: string }
        Returns: {
          areas: string[]
          bio: string
          category: string
          done: number
          id: string
          kind: string
          name: string
          photo_url: string
          photos: number
          priority: number
          rating: number
          reviews: number
          specialty: string
          verified: boolean
        }[]
      }
      service_plan_of: {
        Args: { _provider: string }
        Returns: {
          code: string
          created_at: string
          features: string[]
          id: string
          is_active: boolean
          max_photos: number
          monthly_price: number | null
          monthly_requests: number | null
          name: string
          priority: number
          sort_order: number
          yearly_price: number | null
        }
        SetofOptions: {
          from: "*"
          to: "service_plans"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      service_provider_profile: { Args: { _id: string }; Returns: Json }
      service_provider_rating: {
        Args: { _provider: string }
        Returns: Record<string, unknown>
      }
      service_provider_user_id: { Args: { _provider: string }; Returns: string }
      service_requests_this_month: {
        Args: { _provider: string }
        Returns: number
      }
      service_stage: {
        Args: { _offered: boolean; _status: string; _work: string }
        Returns: string
      }
      set_direct_block: {
        Args: { _blocked: boolean; _thread: string }
        Returns: undefined
      }
      set_direct_thread_closed: {
        Args: { _closed: boolean; _thread: string }
        Returns: undefined
      }
      set_lead_chat_closed: {
        Args: { _closed: boolean; _lead: string }
        Returns: undefined
      }
      set_mall_images: {
        Args: { _images: string[]; _mall: string }
        Returns: undefined
      }
      set_personalization: {
        Args: { _device?: string; _on: boolean }
        Returns: boolean
      }
      shared_mask: { Args: { _t: string }; Returns: string }
      shared_notify_signups: { Args: { _send?: boolean }; Returns: number }
      shared_owner_reply: {
        Args: { _message?: string; _request: string; _stage: string }
        Returns: undefined
      }
      shared_request_role: { Args: { _request: string }; Returns: string }
      shared_send: {
        Args: { _body: string; _request: string }
        Returns: undefined
      }
      shared_send_alerts: {
        Args: {
          _kind: string
          _u: Omit<
            Database["public"]["Tables"]["shared_units"]["Row"],
            Database["public"]["Tables"]["shared_units"]["ComputedFields"]
          >
        }
        Returns: number
      }
      shared_tell_customer: {
        Args: {
          _msg: string
          _r: Omit<
            Database["public"]["Tables"]["shared_requests"]["Row"],
            Database["public"]["Tables"]["shared_requests"]["ComputedFields"]
          >
          _title: string
        }
        Returns: undefined
      }
      shared_thread: {
        Args: { _request: string }
        Returns: {
          body: string
          created_at: string
          id: string
          mine: boolean
          sender: string
        }[]
      }
      shared_unit_public: {
        Args: { _id: string }
        Returns: {
          area: string
          deposit: number
          description: string
          free_places: number
          gender: string
          id: string
          includes: string[]
          kind: string
          monthly_price: number
          near: string
          photos: string[]
          title: string
          total_places: number
          updated_at: string
        }[]
      }
      shared_units_public: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          description: string
          featured: boolean
          free_places: number
          gender: string
          id: string
          kind: string
          monthly_price: number
          near: string
          photos: string[]
          title: string
          total_places: number
        }[]
      }
      social_backfill: { Args: Record<PropertyKey, never>; Returns: number }
      social_claim: {
        Args: { _n?: number }
        Returns: {
          attempts: number
          caption: string | null
          card_url: string | null
          created_at: string
          error: string | null
          group_id: string | null
          group_type: string | null
          id: string
          instant: boolean
          kind: string
          label: string | null
          next_attempt_at: string
          posted_at: string | null
          property_id: string | null
          results: NonNullable<Json>
          scheduled_for: string | null
          status: string
          unit_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "social_posts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      social_daily_units: { Args: Record<PropertyKey, never>; Returns: number }
      social_enqueue_group: {
        Args: { _created: string; _id: string; _name: string; _type: string }
        Returns: undefined
      }
      social_finish: {
        Args: {
          _caption?: string
          _card_url?: string
          _error: string
          _id: string
          _results: Json
          _retry_minutes?: number
          _status: string
        }
        Returns: undefined
      }
      social_free_slots: { Args: Record<PropertyKey, never>; Returns: string[] }
      source_from_utm: { Args: { _u: Json }; Returns: string }
      spotlight_taken_days: {
        Args: { _from: string; _to: string }
        Returns: string[]
      }
      staff_can: {
        Args: { _need?: string; _section: string }
        Returns: boolean
      }
      staff_leads_all: { Args: Record<PropertyKey, never>; Returns: boolean }
      start_broker_trial: { Args: { _broker: string }; Returns: undefined }
      start_direct_thread: { Args: { _broker?: string }; Returns: string }
      start_owner_trial: {
        Args: { _kind: string; _phone: string }
        Returns: undefined
      }
      submit_wanted_offer: {
        Args: {
          _details?: string
          _name: string
          _phone: string
          _request: string
        }
        Returns: string
      }
      sync_broker_access: {
        Args: { _broker: string; _limit?: boolean }
        Returns: string
      }
      sync_owner_access: {
        Args: { _limit?: boolean; _phone: string }
        Returns: string
      }
      today_spotlight: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          city: string
          id: string
          image_url: string
          price: number
          status: string
          title: string
        }[]
      }
      track_app_open: {
        Args: { _device: string; _platform: string }
        Returns: undefined
      }
      track_app_search: {
        Args: { _device: string; _label: string; _results: number }
        Returns: undefined
      }
      track_events: {
        Args: { _device: string; _events: Json }
        Returns: number
      }
      track_listing: {
        Args: {
          _device: string
          _ids: string[]
          _kind: string
          _source?: string
        }
        Returns: number
      }
      trial_plan_id: { Args: { _audience: string }; Returns: string }
      unit_label: {
        Args: {
          _u: Omit<
            Database["public"]["Tables"]["compound_units"]["Row"],
            Database["public"]["Tables"]["compound_units"]["ComputedFields"]
          >
        }
        Returns: string
      }
      unregister_push_device: { Args: { _token: string }; Returns: undefined }
      vaie_ab_report: { Args: Record<PropertyKey, never>; Returns: Json }
      vaie_ab_set: { Args: { _b?: Json; _name: string }; Returns: Json }
      vaie_ab_variant: {
        Args: { _device: string; _salt: string }
        Returns: string
      }
      vaie_admin: { Args: Record<PropertyKey, never>; Returns: Json }
      vaie_admin_set: { Args: { _patch: Json }; Returns: Json }
      vaie_also_viewed: { Args: { _id: string }; Returns: string[] }
      vaie_check_weights: { Args: { _w: Json }; Returns: undefined }
      vaie_event_weight: {
        Args: { _event: string; _value: Json }
        Returns: number
      }
      vaie_explain_profile: { Args: { _ref: string }; Returns: Json }
      vaie_followers: {
        Args: { _id: string }
        Returns: {
          user_id: string
        }[]
      }
      vaie_funnel: { Args: { _days?: number }; Returns: Json }
      vaie_intent_for: {
        Args: {
          _at?: string
          _device: string
          _targets: string[]
          _user: string
        }
        Returns: Json
      }
      vaie_lead_targets: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string[]
      }
      vaie_metrics: { Args: { _days?: number }; Returns: Json }
      vaie_money: { Args: { _n: number }; Returns: string }
      vaie_public: { Args: Record<PropertyKey, never>; Returns: Json }
      vaie_quality: { Args: { _days?: number }; Returns: Json }
      vaie_queue_followers: {
        Args: {
          _id: string
          _kind: string
          _message: string
          _owner: string
          _title: string
          _url: string
        }
        Returns: undefined
      }
      vaie_queue_matches: { Args: { _limit?: number }; Returns: number }
      vaie_refresh_also: { Args: Record<PropertyKey, never>; Returns: number }
      vaie_refresh_intent: { Args: { _limit?: number }; Returns: number }
      vaie_refresh_popular: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      vaie_refresh_profiles: { Args: { _limit?: number }; Returns: number }
      vaie_run: { Args: Record<PropertyKey, never>; Returns: Json }
      vaie_send_notifications: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      vaie_weights_restore: { Args: { _id: number }; Returns: number }
      vaie_weights_save: {
        Args: { _note?: string; _weights: Json }
        Returns: number
      }
      valunivo_account_on: { Args: { _id: string }; Returns: boolean }
      valunivo_accounts: { Args: Record<PropertyKey, never>; Returns: Json }
      valunivo_apply: { Args: { _c: Json }; Returns: string }
      valunivo_catalog_fill: { Args: { _account?: string }; Returns: number }
      valunivo_catalog_resync: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      valunivo_catalog_run: { Args: { _limit?: number }; Returns: number }
      valunivo_check: { Args: { _now?: string }; Returns: number }
      valunivo_item: { Args: { _id: string; _kind: string }; Returns: Json }
      valunivo_lead_account: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: string
      }
      valunivo_lead_payload: {
        Args: {
          l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      valunivo_post: {
        Args: {
          _again?: number
          _kind: string
          _label: string
          _payload: Json
          _ref: string
        }
        Returns: number
      }
      valunivo_pull_run: { Args: Record<PropertyKey, never>; Returns: number }
      valunivo_save: {
        Args: { _active: boolean; _key?: string; _url: string }
        Returns: undefined
      }
      valunivo_set_accounts: {
        Args: { _ids: string[]; _on: boolean }
        Returns: number
      }
      valunivo_status: { Args: Record<PropertyKey, never>; Returns: Json }
      valunivo_test: { Args: Record<PropertyKey, never>; Returns: number }
      wa_assign_owner: {
        Args: { _phone: string; _property: string }
        Returns: string
      }
      wa_assign_unit: {
        Args: { _kind: string; _no: number; _phone: string }
        Returns: string
      }
      wa_dispatch_due: { Args: { _at?: string }; Returns: boolean }
      wa_mark_read: { Args: { _phone: string }; Returns: undefined }
      wa_member_sees: {
        Args: { _member: string; _pool: string[] }
        Returns: boolean
      }
      wa_notify_owner: {
        Args: { _msg: string; _phone: string }
        Returns: undefined
      }
      wa_notify_team: {
        Args: { _msg: string; _phone: string; _title: string }
        Returns: undefined
      }
      wa_owner_assign: {
        Args: { _id: string; _member: string }
        Returns: undefined
      }
      wa_owner_messages: {
        Args: { _id: string }
        Returns: {
          body: string
          created_at: string
          direction: string
          id: string
          sender: string
          status: string
        }[]
      }
      wa_owner_take: { Args: { _id: string }; Returns: boolean }
      wa_owner_threads: {
        Args: Record<PropertyKey, never>
        Returns: {
          can_reply: boolean
          id: string
          is_current: boolean
          last_at: string
          last_message: string
          member_id: string
          member_name: string
          name: string
          phone_tail: string
          property_code: number
          property_id: string
          property_title: string
          unread: number
          waiting: boolean
        }[]
      }
      wa_release_owner: { Args: { _phone: string }; Returns: undefined }
      wa_route_member: {
        Args: { _company: string; _id: string; _kind: string; _phone: string }
        Returns: Record<string, unknown>
      }
      wanted_board: {
        Args: Record<PropertyKey, never>
        Returns: {
          area: string
          budget: number
          created_at: string
          id: string
          lead_no: number
          note: string
          property_type: string
          purpose: string
        }[]
      }
      wanted_is_open: {
        Args: {
          _l: Omit<
            Database["public"]["Tables"]["leads"]["Row"],
            Database["public"]["Tables"]["leads"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      wanted_safe_text: { Args: { _max: number; _t: string }; Returns: string }
      whatsapp_inbound_lead: {
        Args: { _msg_id: string; _name: string; _phone: string; _text: string }
        Returns: string
      }
      work_minutes: { Args: { _from: string; _to: string }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "broker" | "staff"
      lead_stage:
        | "new"
        | "contacted"
        | "viewing"
        | "negotiating"
        | "won"
        | "lost"
        | "qualified"
        | "visit_scheduled"
        | "visited"
        | "reserved"
        | "contracted"
        | "sold"
        | "postponed"
      review_status: "draft" | "pending" | "approved" | "rejected"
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
      app_role: ["admin", "broker", "staff"],
      lead_stage: [
        "new",
        "contacted",
        "viewing",
        "negotiating",
        "won",
        "lost",
        "qualified",
        "visit_scheduled",
        "visited",
        "reserved",
        "contracted",
        "sold",
        "postponed",
      ],
      review_status: ["draft", "pending", "approved", "rejected"],
    },
  },
} as const
