-- Standarisasi kapitalisasi tag "Putri Lor (banat Pusat)" -> "Putri Lor (Banat Pusat)"
UPDATE public.santri
SET asrama = regexp_replace(asrama, '\(banat pusat\)', '(Banat Pusat)', 'gi')
WHERE asrama ILIKE '%(banat pusat)%'
  AND asrama NOT LIKE '%(Banat Pusat)%';
