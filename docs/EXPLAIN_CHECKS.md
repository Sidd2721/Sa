# Dashboard query-plan checks

Run these against TEST after migrations are deployed, with RLS enabled and a
representative seed. Save the real output beside the release evidence.

```sql
explain (analyze, buffers, format json)
select * from public.profiles where center_id = '<center>' order by created_at desc limit 50;

explain (analyze, buffers, format json)
select * from public.posts where channel_id = '<channel>'
  and greatest(updated_at, publish_at) >= now() - interval '60 seconds';

explain (analyze, buffers, format json)
select * from public.cards where user_id = '<user>' and card_date between '<start>' and '<end>';
```

The measured result is **BLOCKED** until the TEST schema and 2,000-devotee
dataset are deployed. Do not record a made-up latency.
