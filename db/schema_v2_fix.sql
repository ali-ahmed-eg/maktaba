-- مكتبة على أحمد — إصلاح صغير بعد ترقية ٢
-- المشكلة: الإدخال في page_views بيرجع "permission denied for sequence page_views_id_seq"
-- لأن الدور anon/authenticated مش معاه صلاحية على الـsequence بتاع الـid.
-- شغّل الملف ده في SQL Editor (آمن يتشغل أكتر من مرة).

grant usage, select on all sequences in schema public to anon, authenticated;
grant usage, select on sequence public.page_views_id_seq to anon, authenticated;
