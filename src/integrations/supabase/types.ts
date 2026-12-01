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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      admin_alert_config: {
        Row: {
          endpoint: string | null
          id: boolean
        }
        ComputedFields: never
        Insert: {
          endpoint?: string | null
          id?: boolean
        }
        Update: {
          endpoint?: string | null
          id?: boolean
        }
        Relationships: []
      }
      admin_alert_dispatch: {
        Row: {
          claimed: boolean
          created_at: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          claimed?: boolean
          created_at?: string
          id?: string
          token?: string
        }
        Update: {
          claimed?: boolean
          created_at?: string
          id?: string
          token?: string
        }
        Relationships: []
      }
      admin_alert_log: {
        Row: {
          created_at: string
          event_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_key: string
        }
        Update: {
          created_at?: string
          event_key?: string
        }
        Relationships: []
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          target: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target?: string | null
        }
        Relationships: []
      }
      admin_email_messages: {
        Row: {
          audience: string
          body: string
          button_label: string | null
          button_url: string | null
          created_at: string
          error: string | null
          heading: string | null
          id: string
          recipient_email: string
          recipient_name: string | null
          sent_by: string | null
          status: string
          subject: string
          template_id: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string
          body: string
          button_label?: string | null
          button_url?: string | null
          created_at?: string
          error?: string | null
          heading?: string | null
          id?: string
          recipient_email: string
          recipient_name?: string | null
          sent_by?: string | null
          status?: string
          subject: string
          template_id?: string | null
        }
        Update: {
          audience?: string
          body?: string
          button_label?: string | null
          button_url?: string | null
          created_at?: string
          error?: string | null
          heading?: string | null
          id?: string
          recipient_email?: string
          recipient_name?: string | null
          sent_by?: string | null
          status?: string
          subject?: string
          template_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_email_messages_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "admin_email_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_email_templates: {
        Row: {
          body: string
          button_label: string | null
          button_url: string | null
          category: string
          created_at: string
          created_by: string | null
          heading: string | null
          id: string
          name: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          button_label?: string | null
          button_url?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          heading?: string | null
          id?: string
          name: string
          subject: string
          updated_at?: string
        }
        Update: {
          body?: string
          button_label?: string | null
          button_url?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          heading?: string | null
          id?: string
          name?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      admin_settings: {
        Row: {
          created_at: string
          id: string
          key: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          updated_at?: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      affiliate_clicks: {
        Row: {
          category_name: string | null
          clicked_at: string
          country_code: string | null
          id: string
          listing_id: string
          product_id: string | null
          region: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          category_name?: string | null
          clicked_at?: string
          country_code?: string | null
          id?: string
          listing_id: string
          product_id?: string | null
          region?: string | null
          user_agent?: string | null
        }
        Update: {
          category_name?: string | null
          clicked_at?: string
          country_code?: string | null
          id?: string
          listing_id?: string
          product_id?: string | null
          region?: string | null
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "affiliate_clicks_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "platform_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affiliate_clicks_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_search_cache: {
        Row: {
          cache_key: string
          created_at: string
          response: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          cache_key: string
          created_at?: string
          response: NonNullable<Json>
        }
        Update: {
          cache_key?: string
          created_at?: string
          response?: NonNullable<Json>
        }
        Relationships: []
      }
      animatics: {
        Row: {
          audio_track_url: string | null
          created_at: string
          duration_seconds: number | null
          frame_timings: NonNullable<Json>
          id: string
          project_id: string | null
          scene_id: string | null
          status: string
          thumbnail_url: string | null
          title: string | null
          updated_at: string
          user_id: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          audio_track_url?: string | null
          created_at?: string
          duration_seconds?: number | null
          frame_timings?: NonNullable<Json>
          id?: string
          project_id?: string | null
          scene_id?: string | null
          status?: string
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string | null
          video_url?: string | null
        }
        Update: {
          audio_track_url?: string | null
          created_at?: string
          duration_seconds?: number | null
          frame_timings?: NonNullable<Json>
          id?: string
          project_id?: string | null
          scene_id?: string | null
          status?: string
          thumbnail_url?: string | null
          title?: string | null
          updated_at?: string
          user_id?: string | null
          video_url?: string | null
        }
        Relationships: []
      }
      banners: {
        Row: {
          created_at: string
          display_order: number
          id: string
          image_url: string | null
          is_active: boolean
          link_url: string | null
          media_type: string
          media_url: string | null
          placement: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          link_url?: string | null
          media_type?: string
          media_url?: string | null
          placement?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          link_url?: string | null
          media_type?: string
          media_url?: string | null
          placement?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      book_print_specs: {
        Row: {
          cover_path: string
          created_at: string
          interior_path: string
          owner_id: string
          pod_package_id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          cover_path: string
          created_at?: string
          interior_path: string
          owner_id: string
          pod_package_id: string
          product_id: string
        }
        Update: {
          cover_path?: string
          created_at?: string
          interior_path?: string
          owner_id?: string
          pod_package_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_print_specs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          show_on_home: boolean
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          show_on_home?: boolean
          slug: string
        }
        Update: {
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          show_on_home?: boolean
          slug?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      collections: {
        Row: {
          cover_url: string | null
          created_at: string
          description: string | null
          display_order: number
          id: string
          is_active: boolean
          name: string
          owner_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
          owner_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
          owner_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      community_groups: {
        Row: {
          cover_url: string | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          join_policy: string
          name: string
          owner_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          join_policy?: string
          name: string
          owner_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          join_policy?: string
          name?: string
          owner_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      community_members: {
        Row: {
          created_at: string
          group_id: string
          id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          role?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "community_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      community_messages: {
        Row: {
          body: string
          created_at: string
          group_id: string
          id: string
          media_type: string | null
          media_url: string | null
          product_ids: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          group_id: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          product_ids?: string[]
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          product_ids?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "community_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      community_post_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          media_type: string | null
          media_url: string | null
          post_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          post_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          post_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_post_likes: {
        Row: {
          created_at: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "community_post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "community_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      community_posts: {
        Row: {
          author_id: string
          body: string
          collab_meta: NonNullable<Json>
          created_at: string
          group_id: string
          id: string
          image_urls: string[]
          is_pinned: boolean
          kind: string
          product_ids: string[]
          updated_at: string
          video_urls: string[]
        }
        ComputedFields: never
        Insert: {
          author_id: string
          body: string
          collab_meta?: NonNullable<Json>
          created_at?: string
          group_id: string
          id?: string
          image_urls?: string[]
          is_pinned?: boolean
          kind?: string
          product_ids?: string[]
          updated_at?: string
          video_urls?: string[]
        }
        Update: {
          author_id?: string
          body?: string
          collab_meta?: NonNullable<Json>
          created_at?: string
          group_id?: string
          id?: string
          image_urls?: string[]
          is_pinned?: boolean
          kind?: string
          product_ids?: string[]
          updated_at?: string
          video_urls?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "community_posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "community_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_transactions: {
        Row: {
          created_at: string
          delta: number
          generation_id: string | null
          id: string
          meta: Json | null
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          generation_id?: string | null
          id?: string
          meta?: Json | null
          reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          generation_id?: string | null
          id?: string
          meta?: Json | null
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      curator_ambassadors: {
        Row: {
          code: string
          created_at: string
          email: string
          full_name: string
          id: string
          instagram: string | null
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          email: string
          full_name: string
          id?: string
          instagram?: string | null
          is_active?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          instagram?: string | null
          is_active?: boolean
        }
        Relationships: []
      }
      curator_applications: {
        Row: {
          admin_notes: string | null
          audience_size: string | null
          country: string | null
          created_at: string
          desired_shop_name: string | null
          email: string
          follow_up_step: number
          full_name: string
          id: string
          instagram: string | null
          message: string | null
          next_follow_up_at: string | null
          niche: string | null
          phone: string | null
          pinterest: string | null
          referral_code: string | null
          seller_type: string | null
          social_handle: string | null
          stage: string
          status: string
          tiktok: string | null
          updated_at: string
          website: string | null
          youtube: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          audience_size?: string | null
          country?: string | null
          created_at?: string
          desired_shop_name?: string | null
          email: string
          follow_up_step?: number
          full_name: string
          id?: string
          instagram?: string | null
          message?: string | null
          next_follow_up_at?: string | null
          niche?: string | null
          phone?: string | null
          pinterest?: string | null
          referral_code?: string | null
          seller_type?: string | null
          social_handle?: string | null
          stage?: string
          status?: string
          tiktok?: string | null
          updated_at?: string
          website?: string | null
          youtube?: string | null
        }
        Update: {
          admin_notes?: string | null
          audience_size?: string | null
          country?: string | null
          created_at?: string
          desired_shop_name?: string | null
          email?: string
          follow_up_step?: number
          full_name?: string
          id?: string
          instagram?: string | null
          message?: string | null
          next_follow_up_at?: string | null
          niche?: string | null
          phone?: string | null
          pinterest?: string | null
          referral_code?: string | null
          seller_type?: string | null
          social_handle?: string | null
          stage?: string
          status?: string
          tiktok?: string | null
          updated_at?: string
          website?: string | null
          youtube?: string | null
        }
        Relationships: []
      }
      curator_payouts: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          notes: string | null
          paid_at: string | null
          period_label: string | null
          reference: string | null
          shop_owner_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_label?: string | null
          reference?: string | null
          shop_owner_id: string
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          notes?: string | null
          paid_at?: string | null
          period_label?: string | null
          reference?: string | null
          shop_owner_id?: string
          status?: string
        }
        Relationships: []
      }
      deal_watchdog_events: {
        Row: {
          created_at: string
          current_in_stock: boolean | null
          current_price: number | null
          drop_percent: number | null
          id: string
          kind: string
          listing_id: string
          previous_in_stock: boolean | null
          previous_price: number | null
          product_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_in_stock?: boolean | null
          current_price?: number | null
          drop_percent?: number | null
          id?: string
          kind: string
          listing_id: string
          previous_in_stock?: boolean | null
          previous_price?: number | null
          product_id: string
          status?: string
        }
        Update: {
          created_at?: string
          current_in_stock?: boolean | null
          current_price?: number | null
          drop_percent?: number | null
          id?: string
          kind?: string
          listing_id?: string
          previous_in_stock?: boolean | null
          previous_price?: number | null
          product_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_watchdog_events_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "platform_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_watchdog_events_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      deep_links: {
        Row: {
          amazon_tag: string | null
          clicks: number
          code: string
          created_at: string
          id: string
          owner_id: string | null
          source_url: string
          target_url: string
          title: string | null
        }
        ComputedFields: never
        Insert: {
          amazon_tag?: string | null
          clicks?: number
          code: string
          created_at?: string
          id?: string
          owner_id?: string | null
          source_url: string
          target_url: string
          title?: string | null
        }
        Update: {
          amazon_tag?: string | null
          clicks?: number
          code?: string
          created_at?: string
          id?: string
          owner_id?: string | null
          source_url?: string
          target_url?: string
          title?: string | null
        }
        Relationships: []
      }
      email_subscribers: {
        Row: {
          created_at: string
          email: string
          id: string
          is_active: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          is_active?: boolean
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
        }
        Relationships: []
      }
      feature_credit_costs: {
        Row: {
          cost: number
          feature: string
          label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cost?: number
          feature: string
          label?: string | null
          updated_at?: string
        }
        Update: {
          cost?: number
          feature?: string
          label?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      flash_sales: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          is_active: boolean
          product_id: string
          sale_price: number
          starts_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          is_active?: boolean
          product_id: string
          sale_price: number
          starts_at?: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          is_active?: boolean
          product_id?: string
          sale_price?: number
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "flash_sales_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      home_discovery_tiles: {
        Row: {
          ai_hint: string | null
          created_at: string
          description: string | null
          display_order: number
          ends_on: string | null
          id: string
          image_url: string | null
          is_active: boolean
          kind: string
          starts_on: string | null
          tagline: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_hint?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          ends_on?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          kind: string
          starts_on?: string | null
          tagline?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          ai_hint?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          ends_on?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          kind?: string
          starts_on?: string | null
          tagline?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      home_merchandising_rules: {
        Row: {
          action: string
          active_from: string
          active_until: string | null
          created_at: string
          creator_id: string
          id: string
          is_active: boolean
          priority: number
          product_id: string
          reason: string | null
          tab: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          active_from?: string
          active_until?: string | null
          created_at?: string
          creator_id: string
          id?: string
          is_active?: boolean
          priority?: number
          product_id: string
          reason?: string | null
          tab: string
          updated_at?: string
        }
        Update: {
          action?: string
          active_from?: string
          active_until?: string | null
          created_at?: string
          creator_id?: string
          id?: string
          is_active?: boolean
          priority?: number
          product_id?: string
          reason?: string | null
          tab?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "home_merchandising_rules_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_magnet_signups: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          guide: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          guide: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          guide?: string
          id?: string
        }
        Relationships: []
      }
      live_show_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          show_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          show_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          show_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_show_messages_show_id_fkey"
            columns: ["show_id"]
            isOneToOne: false
            referencedRelation: "live_shows"
            referencedColumns: ["id"]
          },
        ]
      }
      live_show_products: {
        Row: {
          created_at: string
          id: string
          is_on_air: boolean
          product_id: string
          show_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_on_air?: boolean
          product_id: string
          show_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_on_air?: boolean
          product_id?: string
          show_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "live_show_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "live_show_products_show_id_fkey"
            columns: ["show_id"]
            isOneToOne: false
            referencedRelation: "live_shows"
            referencedColumns: ["id"]
          },
        ]
      }
      live_show_rsvps: {
        Row: {
          created_at: string
          id: string
          show_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          show_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          show_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_show_rsvps_show_id_fkey"
            columns: ["show_id"]
            isOneToOne: false
            referencedRelation: "live_shows"
            referencedColumns: ["id"]
          },
        ]
      }
      live_shows: {
        Row: {
          cover_url: string | null
          created_at: string
          description: string | null
          ended_at: string | null
          id: string
          is_active: boolean
          is_platform: boolean
          owner_id: string
          replay_url: string | null
          scheduled_at: string
          slug: string
          started_at: string | null
          status: string
          stream_url: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          ended_at?: string | null
          id?: string
          is_active?: boolean
          is_platform?: boolean
          owner_id: string
          replay_url?: string | null
          scheduled_at?: string
          slug: string
          started_at?: string | null
          status?: string
          stream_url?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          description?: string | null
          ended_at?: string | null
          id?: string
          is_active?: boolean
          is_platform?: boolean
          owner_id?: string
          replay_url?: string | null
          scheduled_at?: string
          slug?: string
          started_at?: string | null
          status?: string
          stream_url?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      lulu_fulfillments: {
        Row: {
          job_id: string | null
          last_error: string | null
          order_id: string
          shipments: NonNullable<Json>
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          job_id?: string | null
          last_error?: string | null
          order_id: string
          shipments?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Update: {
          job_id?: string | null
          last_error?: string | null
          order_id?: string
          shipments?: NonNullable<Json>
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lulu_fulfillments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_control: {
        Row: {
          contact: string | null
          enabled: boolean
          singleton: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          contact?: string | null
          enabled?: boolean
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          contact?: string | null
          enabled?: boolean
          singleton?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      music_tracks: {
        Row: {
          artist: string | null
          audio_url: string
          created_at: string
          duration_seconds: number | null
          external_id: string | null
          id: string
          preview_url: string | null
          source: string
          tags: string[] | null
          title: string
        }
        ComputedFields: never
        Insert: {
          artist?: string | null
          audio_url: string
          created_at?: string
          duration_seconds?: number | null
          external_id?: string | null
          id?: string
          preview_url?: string | null
          source?: string
          tags?: string[] | null
          title: string
        }
        Update: {
          artist?: string | null
          audio_url?: string
          created_at?: string
          duration_seconds?: number | null
          external_id?: string | null
          id?: string
          preview_url?: string | null
          source?: string
          tags?: string[] | null
          title?: string
        }
        Relationships: []
      }
      network_connections: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          message: string | null
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          message?: string | null
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          message?: string | null
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      network_profiles: {
        Row: {
          bio: string | null
          created_at: string
          headline: string | null
          is_visible: boolean
          location: string | null
          looking_for: string[]
          niches: string[]
          open_to_collab: boolean
          socials: NonNullable<Json>
          updated_at: string
          user_id: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          headline?: string | null
          is_visible?: boolean
          location?: string | null
          looking_for?: string[]
          niches?: string[]
          open_to_collab?: boolean
          socials?: NonNullable<Json>
          updated_at?: string
          user_id: string
          website?: string | null
        }
        Update: {
          bio?: string | null
          created_at?: string
          headline?: string | null
          is_visible?: boolean
          location?: string | null
          looking_for?: string[]
          niches?: string[]
          open_to_collab?: boolean
          socials?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          website?: string | null
        }
        Relationships: []
      }
      order_items: {
        Row: {
          created_at: string
          customization: NonNullable<Json>
          id: string
          image_url: string | null
          line_total: number
          order_id: string
          product_id: string | null
          quantity: number
          title: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customization?: NonNullable<Json>
          id?: string
          image_url?: string | null
          line_total?: number
          order_id: string
          product_id?: string | null
          quantity?: number
          title: string
          unit_price?: number
        }
        Update: {
          created_at?: string
          customization?: NonNullable<Json>
          id?: string
          image_url?: string | null
          line_total?: number
          order_id?: string
          product_id?: string | null
          quantity?: number
          title?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_line1: string
          address_line2: string | null
          carrier: string | null
          city: string
          country: string
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string
          customer_phone: string
          discount: number
          id: string
          notes: string | null
          order_number: string
          owner_id: string | null
          payment_method: string
          payment_status: string
          postal_code: string
          printful_order_id: string | null
          printful_status: string | null
          printify_order_id: string | null
          printify_status: string | null
          promo_code: string | null
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          shipping_fee: number
          shipping_zone_id: string | null
          state: string | null
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          subtotal: number
          tax: number
          total: number
          tracking_number: string | null
          tracking_url: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address_line1: string
          address_line2?: string | null
          carrier?: string | null
          city: string
          country?: string
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name: string
          customer_phone: string
          discount?: number
          id?: string
          notes?: string | null
          order_number?: string
          owner_id?: string | null
          payment_method?: string
          payment_status?: string
          postal_code: string
          printful_order_id?: string | null
          printful_status?: string | null
          printify_order_id?: string | null
          printify_status?: string | null
          promo_code?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          shipping_fee?: number
          shipping_zone_id?: string | null
          state?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subtotal?: number
          tax?: number
          total?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          address_line1?: string
          address_line2?: string | null
          carrier?: string | null
          city?: string
          country?: string
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string
          discount?: number
          id?: string
          notes?: string | null
          order_number?: string
          owner_id?: string | null
          payment_method?: string
          payment_status?: string
          postal_code?: string
          printful_order_id?: string | null
          printful_status?: string | null
          printify_order_id?: string | null
          printify_status?: string | null
          promo_code?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          shipping_fee?: number
          shipping_zone_id?: string | null
          state?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          subtotal?: number
          tax?: number
          total?: number
          tracking_number?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_shipping_zone_id_fkey"
            columns: ["shipping_zone_id"]
            isOneToOne: false
            referencedRelation: "shipping_zones"
            referencedColumns: ["id"]
          },
        ]
      }
      page_views: {
        Row: {
          country_code: string | null
          created_at: string
          device: string | null
          id: string
          is_heartbeat: boolean
          page_title: string | null
          path: string
          referrer: string | null
          region: string | null
          session_id: string
          shop_slug: string | null
        }
        ComputedFields: never
        Insert: {
          country_code?: string | null
          created_at?: string
          device?: string | null
          id?: string
          is_heartbeat?: boolean
          page_title?: string | null
          path: string
          referrer?: string | null
          region?: string | null
          session_id: string
          shop_slug?: string | null
        }
        Update: {
          country_code?: string | null
          created_at?: string
          device?: string | null
          id?: string
          is_heartbeat?: boolean
          page_title?: string | null
          path?: string
          referrer?: string | null
          region?: string | null
          session_id?: string
          shop_slug?: string | null
        }
        Relationships: []
      }
      platform_listings: {
        Row: {
          affiliate_url: string | null
          created_at: string
          delivery_time: string | null
          id: string
          in_stock: boolean
          original_price: number | null
          platform_id: string
          price: number
          price_fetched_at: string
          product_id: string
          rating: number | null
          review_count: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          affiliate_url?: string | null
          created_at?: string
          delivery_time?: string | null
          id?: string
          in_stock?: boolean
          original_price?: number | null
          platform_id: string
          price: number
          price_fetched_at?: string
          product_id: string
          rating?: number | null
          review_count?: number | null
          updated_at?: string
        }
        Update: {
          affiliate_url?: string | null
          created_at?: string
          delivery_time?: string | null
          id?: string
          in_stock?: boolean
          original_price?: number | null
          platform_id?: string
          price?: number
          price_fetched_at?: string
          product_id?: string
          rating?: number | null
          review_count?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_listings_platform_id_fkey"
            columns: ["platform_id"]
            isOneToOne: false
            referencedRelation: "platforms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_listings_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      platforms: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          website_url?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          website_url?: string | null
        }
        Relationships: []
      }
      pod_blanks: {
        Row: {
          created_at: string
          external_product_id: string
          id: string
          image_url: string | null
          is_active: boolean
          print_provider_id: number | null
          provider: string
          title: string
          variants: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_product_id: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          print_provider_id?: number | null
          provider: string
          title: string
          variants?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          external_product_id?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          print_provider_id?: number | null
          provider?: string
          title?: string
          variants?: NonNullable<Json>
        }
        Relationships: []
      }
      pod_designs: {
        Row: {
          created_at: string
          id: string
          image_url: string
          owner_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          owner_id?: string | null
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          owner_id?: string | null
          title?: string
        }
        Relationships: []
      }
      price_history: {
        Row: {
          id: string
          listing_id: string
          price: number
          recorded_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          listing_id: string
          price: number
          recorded_at?: string
        }
        Update: {
          id?: string
          listing_id?: string
          price?: number
          recorded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_history_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "platform_listings"
            referencedColumns: ["id"]
          },
        ]
      }
      printify_sync_config: {
        Row: {
          endpoint: string
          id: boolean
        }
        ComputedFields: never
        Insert: {
          endpoint: string
          id?: boolean
        }
        Update: {
          endpoint?: string
          id?: boolean
        }
        Relationships: []
      }
      printify_sync_dispatch: {
        Row: {
          account_id: string
          claimed: boolean
          created_at: string
          id: string
          page: number
          token: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          claimed?: boolean
          created_at?: string
          id?: string
          page?: number
          token?: string
        }
        Update: {
          account_id?: string
          claimed?: boolean
          created_at?: string
          id?: string
          page?: number
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "printify_sync_dispatch_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "shop_pod_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      product_ad_videos: {
        Row: {
          approved: boolean
          aspect_ratio: string | null
          created_at: string
          duration_seconds: number | null
          engine: string | null
          id: string
          model: string | null
          music_audio_url: string | null
          music_track_id: string | null
          original_video_url: string | null
          product_id: string
          prompt: string | null
          request_id: string | null
          resolution: string | null
          response_url: string | null
          scene_plan: Json | null
          status: string
          status_url: string | null
          thumbnail_url: string | null
          updated_at: string
          video_url: string
        }
        ComputedFields: never
        Insert: {
          approved?: boolean
          aspect_ratio?: string | null
          created_at?: string
          duration_seconds?: number | null
          engine?: string | null
          id?: string
          model?: string | null
          music_audio_url?: string | null
          music_track_id?: string | null
          original_video_url?: string | null
          product_id: string
          prompt?: string | null
          request_id?: string | null
          resolution?: string | null
          response_url?: string | null
          scene_plan?: Json | null
          status?: string
          status_url?: string | null
          thumbnail_url?: string | null
          updated_at?: string
          video_url: string
        }
        Update: {
          approved?: boolean
          aspect_ratio?: string | null
          created_at?: string
          duration_seconds?: number | null
          engine?: string | null
          id?: string
          model?: string | null
          music_audio_url?: string | null
          music_track_id?: string | null
          original_video_url?: string | null
          product_id?: string
          prompt?: string | null
          request_id?: string | null
          resolution?: string | null
          response_url?: string | null
          scene_plan?: Json | null
          status?: string
          status_url?: string | null
          thumbnail_url?: string | null
          updated_at?: string
          video_url?: string
        }
        Relationships: []
      }
      product_collections: {
        Row: {
          collection_id: string
          created_at: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          product_id: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_collections_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_collections_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          product_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          product_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          product_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      product_likes: {
        Row: {
          created_at: string
          device_id: string
          id: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          id?: string
          product_id: string
        }
        Update: {
          created_at?: string
          device_id?: string
          id?: string
          product_id?: string
        }
        Relationships: []
      }
      product_pushes: {
        Row: {
          id: string
          platform: string
          product_id: string
          pushed_at: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          platform: string
          product_id: string
          pushed_at?: string
        }
        Update: {
          id?: string
          platform?: string
          product_id?: string
          pushed_at?: string
        }
        Relationships: []
      }
      product_spotlight_captions: {
        Row: {
          caption: string
          content_hash: string
          created_at: string
          product_id: string
        }
        ComputedFields: never
        Insert: {
          caption: string
          content_hash: string
          created_at?: string
          product_id: string
        }
        Update: {
          caption?: string
          content_hash?: string
          created_at?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_spotlight_captions_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          allow_custom_design: boolean
          brand_id: string | null
          category_id: string | null
          created_at: string
          custom_design_note: string | null
          expired_at: string | null
          full_description: string | null
          id: string
          image_url: string | null
          image_urls: string[] | null
          is_featured: boolean
          is_hidden: boolean
          owner_id: string | null
          pod_account_id: string | null
          pod_blank_id: string | null
          pod_design_url: string | null
          pod_external_product_id: string | null
          pod_external_variant_id: string | null
          pod_group_id: string | null
          pod_provider: string | null
          pod_variant_title: string | null
          printful_variant_id: number | null
          printify_blueprint_id: number | null
          printify_enabled: boolean
          printify_print_provider_id: number | null
          printify_product_id: string | null
          printify_variant_id: number | null
          rating: number | null
          review_count: number | null
          short_description: string | null
          slug: string | null
          store_type: string
          tags: string[] | null
          title: string
          updated_at: string
          video_urls: string[]
          visualize_mode: string
        }
        ComputedFields: never
        Insert: {
          allow_custom_design?: boolean
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          custom_design_note?: string | null
          expired_at?: string | null
          full_description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[] | null
          is_featured?: boolean
          is_hidden?: boolean
          owner_id?: string | null
          pod_account_id?: string | null
          pod_blank_id?: string | null
          pod_design_url?: string | null
          pod_external_product_id?: string | null
          pod_external_variant_id?: string | null
          pod_group_id?: string | null
          pod_provider?: string | null
          pod_variant_title?: string | null
          printful_variant_id?: number | null
          printify_blueprint_id?: number | null
          printify_enabled?: boolean
          printify_print_provider_id?: number | null
          printify_product_id?: string | null
          printify_variant_id?: number | null
          rating?: number | null
          review_count?: number | null
          short_description?: string | null
          slug?: string | null
          store_type?: string
          tags?: string[] | null
          title: string
          updated_at?: string
          video_urls?: string[]
          visualize_mode?: string
        }
        Update: {
          allow_custom_design?: boolean
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          custom_design_note?: string | null
          expired_at?: string | null
          full_description?: string | null
          id?: string
          image_url?: string | null
          image_urls?: string[] | null
          is_featured?: boolean
          is_hidden?: boolean
          owner_id?: string | null
          pod_account_id?: string | null
          pod_blank_id?: string | null
          pod_design_url?: string | null
          pod_external_product_id?: string | null
          pod_external_variant_id?: string | null
          pod_group_id?: string | null
          pod_provider?: string | null
          pod_variant_title?: string | null
          printful_variant_id?: number | null
          printify_blueprint_id?: number | null
          printify_enabled?: boolean
          printify_print_provider_id?: number | null
          printify_product_id?: string | null
          printify_variant_id?: number | null
          rating?: number | null
          review_count?: number | null
          short_description?: string | null
          slug?: string | null
          store_type?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
          video_urls?: string[]
          visualize_mode?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_pod_account_id_fkey"
            columns: ["pod_account_id"]
            isOneToOne: false
            referencedRelation: "shop_pod_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_pod_group_id_fkey"
            columns: ["pod_group_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email_alerts_enabled: boolean | null
          favorite_categories: string[] | null
          id: string
          preferred_currency: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email_alerts_enabled?: boolean | null
          favorite_categories?: string[] | null
          id: string
          preferred_currency?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email_alerts_enabled?: boolean | null
          favorite_categories?: string[] | null
          id?: string
          preferred_currency?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
          user_id: string
          visual_style: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
          visual_style?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
          user_id?: string
          visual_style?: string | null
        }
        Relationships: []
      }
      promo_codes: {
        Row: {
          amount: number
          code: string
          created_at: string
          discount_type: string
          ends_at: string | null
          id: string
          is_active: boolean
          max_uses: number | null
          min_spend: number
          starts_at: string
          used_count: number
        }
        ComputedFields: never
        Insert: {
          amount?: number
          code: string
          created_at?: string
          discount_type?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_spend?: number
          starts_at?: string
          used_count?: number
        }
        Update: {
          amount?: number
          code?: string
          created_at?: string
          discount_type?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          max_uses?: number | null
          min_spend?: number
          starts_at?: string
          used_count?: number
        }
        Relationships: []
      }
      reel_jobs: {
        Row: {
          approval_status: string
          asset_url: string | null
          caption: string | null
          conversation_id: string | null
          created_at: string
          created_by: string | null
          error: string | null
          hook: string | null
          id: string
          intent: string
          job_id: string
          make_response: Json | null
          product_id: string | null
          request: NonNullable<Json>
          status: string
          updated_at: string
          workspace: string
        }
        ComputedFields: never
        Insert: {
          approval_status?: string
          asset_url?: string | null
          caption?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          hook?: string | null
          id?: string
          intent?: string
          job_id: string
          make_response?: Json | null
          product_id?: string | null
          request?: NonNullable<Json>
          status?: string
          updated_at?: string
          workspace?: string
        }
        Update: {
          approval_status?: string
          asset_url?: string | null
          caption?: string | null
          conversation_id?: string | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          hook?: string | null
          id?: string
          intent?: string
          job_id?: string
          make_response?: Json | null
          product_id?: string | null
          request?: NonNullable<Json>
          status?: string
          updated_at?: string
          workspace?: string
        }
        Relationships: []
      }
      scenes: {
        Row: {
          created_at: string
          description: string | null
          id: string
          project_id: string | null
          scene_number: number | null
          slugline: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          project_id?: string | null
          scene_number?: number | null
          slugline?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          project_id?: string | null
          scene_number?: number | null
          slugline?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenes_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      shipping_zones: {
        Row: {
          created_at: string
          display_order: number
          eta: string | null
          free_over: number | null
          id: string
          is_active: boolean
          name: string
          owner_id: string
          postcode_prefixes: string[]
          rate: number
          regions: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          eta?: string | null
          free_over?: number | null
          id?: string
          is_active?: boolean
          name: string
          owner_id: string
          postcode_prefixes?: string[]
          rate?: number
          regions?: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_order?: number
          eta?: string | null
          free_over?: number | null
          id?: string
          is_active?: boolean
          name?: string
          owner_id?: string
          postcode_prefixes?: string[]
          rate?: number
          regions?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      shop_pod_accounts: {
        Row: {
          created_at: string
          daily_sync_enabled: boolean
          external_shop_id: string
          fulfillment_mode: string
          id: string
          is_active: boolean
          last_sync_at: string | null
          last_sync_error: string | null
          last_sync_imported: number
          owner_id: string
          provider: string
          shop_name: string
          sync_started_at: string | null
          token_ciphertext: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          daily_sync_enabled?: boolean
          external_shop_id: string
          fulfillment_mode?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          last_sync_error?: string | null
          last_sync_imported?: number
          owner_id: string
          provider: string
          shop_name: string
          sync_started_at?: string | null
          token_ciphertext: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          daily_sync_enabled?: boolean
          external_shop_id?: string
          fulfillment_mode?: string
          id?: string
          is_active?: boolean
          last_sync_at?: string | null
          last_sync_error?: string | null
          last_sync_imported?: number
          owner_id?: string
          provider?: string
          shop_name?: string
          sync_started_at?: string | null
          token_ciphertext?: string
          updated_at?: string
        }
        Relationships: []
      }
      store_settings: {
        Row: {
          cod_enabled: boolean
          created_at: string
          default_rate: number
          handling_fee: number
          online_enabled: boolean
          owner_id: string
          return_policy: string | null
          support_email: string | null
          support_phone: string | null
          tax_percent: number
          tracking_note: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cod_enabled?: boolean
          created_at?: string
          default_rate?: number
          handling_fee?: number
          online_enabled?: boolean
          owner_id: string
          return_policy?: string | null
          support_email?: string | null
          support_phone?: string | null
          tax_percent?: number
          tracking_note?: string | null
          updated_at?: string
        }
        Update: {
          cod_enabled?: boolean
          created_at?: string
          default_rate?: number
          handling_fee?: number
          online_enabled?: boolean
          owner_id?: string
          return_policy?: string | null
          support_email?: string | null
          support_phone?: string | null
          tax_percent?: number
          tracking_note?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      store_social_configs: {
        Row: {
          api_key: string | null
          created_at: string
          owner_id: string
          settings: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          created_at?: string
          owner_id: string
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          api_key?: string | null
          created_at?: string
          owner_id?: string
          settings?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      storyboards: {
        Row: {
          action: string | null
          camera_angle: string | null
          created_at: string
          id: string
          image_url: string | null
          lighting: string | null
          mood: string | null
          review_status: string | null
          scene_id: string | null
          shot_type: string | null
          sort_order: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          camera_angle?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          lighting?: string | null
          mood?: string | null
          review_status?: string | null
          scene_id?: string | null
          shot_type?: string | null
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          action?: string | null
          camera_angle?: string | null
          created_at?: string
          id?: string
          image_url?: string | null
          lighting?: string | null
          mood?: string | null
          review_status?: string | null
          scene_id?: string | null
          shot_type?: string | null
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "storyboards_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      studio_media_assets: {
        Row: {
          created_at: string
          id: string
          is_element: boolean
          kind: string
          meta: NonNullable<Json>
          moderation_reason: string | null
          moderation_status: string
          project_id: string | null
          prompt: string | null
          role: string
          storage_path: string | null
          tag: string
          updated_at: string
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_element?: boolean
          kind?: string
          meta?: NonNullable<Json>
          moderation_reason?: string | null
          moderation_status?: string
          project_id?: string | null
          prompt?: string | null
          role?: string
          storage_path?: string | null
          tag?: string
          updated_at?: string
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_element?: boolean
          kind?: string
          meta?: NonNullable<Json>
          moderation_reason?: string | null
          moderation_status?: string
          project_id?: string | null
          prompt?: string | null
          role?: string
          storage_path?: string | null
          tag?: string
          updated_at?: string
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      subadmin_profiles: {
        Row: {
          accent_color: string | null
          allowed_pages: string[]
          amazon_tag: string | null
          avatar_url: string | null
          badges: NonNullable<Json>
          banner_url: string | null
          bio: string | null
          brands: NonNullable<Json>
          collections_meta: NonNullable<Json>
          created_at: string
          display_name: string
          follower_count: number
          is_active: boolean
          is_customizable: boolean
          pod_catalogue_mode: string
          shop_slug: string
          socials: NonNullable<Json>
          store_type: string
          tagline: string | null
          template: string | null
          updated_at: string
          user_id: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          allowed_pages?: string[]
          amazon_tag?: string | null
          avatar_url?: string | null
          badges?: NonNullable<Json>
          banner_url?: string | null
          bio?: string | null
          brands?: NonNullable<Json>
          collections_meta?: NonNullable<Json>
          created_at?: string
          display_name: string
          follower_count?: number
          is_active?: boolean
          is_customizable?: boolean
          pod_catalogue_mode?: string
          shop_slug: string
          socials?: NonNullable<Json>
          store_type?: string
          tagline?: string | null
          template?: string | null
          updated_at?: string
          user_id: string
          verified?: boolean
        }
        Update: {
          accent_color?: string | null
          allowed_pages?: string[]
          amazon_tag?: string | null
          avatar_url?: string | null
          badges?: NonNullable<Json>
          banner_url?: string | null
          bio?: string | null
          brands?: NonNullable<Json>
          collections_meta?: NonNullable<Json>
          created_at?: string
          display_name?: string
          follower_count?: number
          is_active?: boolean
          is_customizable?: boolean
          pod_catalogue_mode?: string
          shop_slug?: string
          socials?: NonNullable<Json>
          store_type?: string
          tagline?: string | null
          template?: string | null
          updated_at?: string
          user_id?: string
          verified?: boolean
        }
        Relationships: []
      }
      user_credits: {
        Row: {
          balance: number
          created_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          updated_at?: string
          user_id?: string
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
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      video_ad_consents: {
        Row: {
          agreed_at: string
          consent_text: string
          face_consent: boolean
          id: string
          run_id: string | null
          seller_id: string
          voice_consent: boolean
        }
        ComputedFields: never
        Insert: {
          agreed_at?: string
          consent_text: string
          face_consent?: boolean
          id?: string
          run_id?: string | null
          seller_id: string
          voice_consent?: boolean
        }
        Update: {
          agreed_at?: string
          consent_text?: string
          face_consent?: boolean
          id?: string
          run_id?: string | null
          seller_id?: string
          voice_consent?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "video_ad_consents_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "video_ad_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      video_ad_credit_ledger: {
        Row: {
          billable: boolean
          created_at: string
          created_by: string | null
          credits: number
          id: string
          note: string | null
          reason: string
          run_id: string | null
          seller_id: string
        }
        ComputedFields: never
        Insert: {
          billable?: boolean
          created_at?: string
          created_by?: string | null
          credits: number
          id?: string
          note?: string | null
          reason: string
          run_id?: string | null
          seller_id: string
        }
        Update: {
          billable?: boolean
          created_at?: string
          created_by?: string | null
          credits?: number
          id?: string
          note?: string | null
          reason?: string
          run_id?: string | null
          seller_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "video_ad_credit_ledger_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "video_ad_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      video_ad_items: {
        Row: {
          angle_type: string
          caption: string | null
          card_text: string
          claimed_at: string | null
          cover_url: string | null
          created_at: string
          custom: boolean
          duration_seconds: number | null
          error: string | null
          id: string
          picked: boolean
          posted_at: string | null
          posted_url: string | null
          qa: Json | null
          qa_notes: string | null
          rank: number
          remake_count: number
          run_id: string
          script: Json | null
          status: string
          updated_at: string
          video_url: string | null
          why: string | null
        }
        ComputedFields: never
        Insert: {
          angle_type: string
          caption?: string | null
          card_text: string
          claimed_at?: string | null
          cover_url?: string | null
          created_at?: string
          custom?: boolean
          duration_seconds?: number | null
          error?: string | null
          id?: string
          picked?: boolean
          posted_at?: string | null
          posted_url?: string | null
          qa?: Json | null
          qa_notes?: string | null
          rank?: number
          remake_count?: number
          run_id: string
          script?: Json | null
          status?: string
          updated_at?: string
          video_url?: string | null
          why?: string | null
        }
        Update: {
          angle_type?: string
          caption?: string | null
          card_text?: string
          claimed_at?: string | null
          cover_url?: string | null
          created_at?: string
          custom?: boolean
          duration_seconds?: number | null
          error?: string | null
          id?: string
          picked?: boolean
          posted_at?: string | null
          posted_url?: string | null
          qa?: Json | null
          qa_notes?: string | null
          rank?: number
          remake_count?: number
          run_id?: string
          script?: Json | null
          status?: string
          updated_at?: string
          video_url?: string | null
          why?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "video_ad_items_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "video_ad_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      video_ad_runs: {
        Row: {
          admin_approved_at: string | null
          admin_approved_by: string | null
          avatar_id: string | null
          brief: NonNullable<Json>
          created_at: string
          face_asset_path: string | null
          face_choice: string | null
          id: string
          music: string
          photo_paths: string[]
          product_id: string | null
          research: Json | null
          seller_id: string
          status: string
          updated_at: string
          voice_choice: string | null
          voice_credit_estimate: number | null
          voice_credits_used: number
        }
        ComputedFields: never
        Insert: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          avatar_id?: string | null
          brief?: NonNullable<Json>
          created_at?: string
          face_asset_path?: string | null
          face_choice?: string | null
          id?: string
          music?: string
          photo_paths?: string[]
          product_id?: string | null
          research?: Json | null
          seller_id: string
          status?: string
          updated_at?: string
          voice_choice?: string | null
          voice_credit_estimate?: number | null
          voice_credits_used?: number
        }
        Update: {
          admin_approved_at?: string | null
          admin_approved_by?: string | null
          avatar_id?: string | null
          brief?: NonNullable<Json>
          created_at?: string
          face_asset_path?: string | null
          face_choice?: string | null
          id?: string
          music?: string
          photo_paths?: string[]
          product_id?: string | null
          research?: Json | null
          seller_id?: string
          status?: string
          updated_at?: string
          voice_choice?: string | null
          voice_credit_estimate?: number | null
          voice_credits_used?: number
        }
        Relationships: [
          {
            foreignKeyName: "video_ad_runs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      video_ad_sellers: {
        Row: {
          free_until: string | null
          max_runs_per_week: number
          monthly_credit_cap: number
          seller_id: string
          trusted: boolean
          trusted_at: string | null
          trusted_by: string | null
          updated_at: string
          weekly_video_credits: number
        }
        ComputedFields: never
        Insert: {
          free_until?: string | null
          max_runs_per_week?: number
          monthly_credit_cap?: number
          seller_id: string
          trusted?: boolean
          trusted_at?: string | null
          trusted_by?: string | null
          updated_at?: string
          weekly_video_credits?: number
        }
        Update: {
          free_until?: string | null
          max_runs_per_week?: number
          monthly_credit_cap?: number
          seller_id?: string
          trusted?: boolean
          trusted_at?: string | null
          trusted_by?: string | null
          updated_at?: string
          weekly_video_credits?: number
        }
        Relationships: []
      }
      wishlists: {
        Row: {
          created_at: string
          id: string
          product_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          product_id?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_analytics_overview: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      admin_cd_api_key_create: {
        Args: { _name: string; _owner_id: string }
        Returns: string
      }
      admin_cd_api_key_update: {
        Args: { _delete?: boolean; _enabled: boolean; _id: string }
        Returns: undefined
      }
      admin_cd_api_keys: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          enabled: boolean
          hint: string
          id: string
          name: string
          owner_id: string
        }[]
      }
      admin_secret_status: {
        Args: { _keys: string[] }
        Returns: {
          hint: string
          is_set: boolean
          key: string
        }[]
      }
      admin_set_secret: {
        Args: { _key: string; _value: string }
        Returns: undefined
      }
      can_access_during_maintenance: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_manage_group: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      claim_admin_alert_events: { Args: { _keys: string[] }; Returns: string[] }
      claim_admin_alerts: {
        Args: { _job_id: string; _token: string }
        Returns: boolean
      }
      claim_printify_sync: {
        Args: { _job_id: string; _token: string }
        Returns: {
          account_id: string
          page: number
        }[]
      }
      dispatch_printify_sync: {
        Args: { _account_id: string; _page?: number }
        Returns: number
      }
      get_active_home_merchandising_rules: {
        Args: { _tab: string }
        Returns: {
          action: string
          priority: number
          product_id: string
        }[]
      }
      get_live_show_rsvp_count: { Args: { _show_id: string }; Returns: number }
      get_product_like_state: {
        Args: { _device_id: string; _product_id: string }
        Returns: Json
      }
      get_product_reach: {
        Args: { days?: number }
        Returns: {
          clicks: number
          product_id: string
        }[]
      }
      get_public_profiles: {
        Args: { _ids: string[] }
        Returns: {
          avatar_url: string
          display_name: string
          id: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_group_member: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_maintenance_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      is_secret_setting: { Args: { _key: string }; Returns: boolean }
      public_price_drops: {
        Args: { _days?: number; _limit?: number }
        Returns: {
          current_price: number
          drop_percent: number
          dropped_at: string
          previous_price: number
          product_id: string
        }[]
      }
      redeem_promo_code: { Args: { _code: string }; Returns: undefined }
      resolve_home_spotlight: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      run_daily_printify_sync: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      set_product_like: {
        Args: { _device_id: string; _liked: boolean; _product_id: string }
        Returns: Json
      }
      spend_credits: {
        Args: {
          _amount: number
          _generation_id?: string
          _meta?: Json
          _user_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "user" | "subadmin"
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
      app_role: ["admin", "user", "subadmin"],
    },
  },
} as const
