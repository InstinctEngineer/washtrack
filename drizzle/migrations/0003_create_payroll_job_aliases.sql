CREATE TABLE public.payroll_job_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name text NOT NULL,
  job_name_normalized text NOT NULL UNIQUE,
  pay_code_id uuid NOT NULL REFERENCES public.payroll_pay_codes(id) ON DELETE CASCADE,
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX payroll_job_aliases_pay_code_id_idx ON public.payroll_job_aliases (pay_code_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payroll_job_aliases TO authenticated;
GRANT ALL ON public.payroll_job_aliases TO service_role;

ALTER TABLE public.payroll_job_aliases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Finance+ manage job aliases"
  ON public.payroll_job_aliases
  FOR ALL
  TO authenticated
  USING ((select public.has_role_or_higher((select auth.uid()), 'finance'::public.app_role)))
  WITH CHECK ((select public.has_role_or_higher((select auth.uid()), 'finance'::public.app_role)));