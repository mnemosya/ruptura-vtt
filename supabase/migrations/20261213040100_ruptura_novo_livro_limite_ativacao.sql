alter function public.ativar_livro_ruptura(text,text,jsonb,jsonb) set statement_timeout to '55s';
notify pgrst, 'reload schema';
