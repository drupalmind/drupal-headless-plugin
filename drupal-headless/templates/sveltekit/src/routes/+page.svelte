<script>
  import "../app.css";
  let { data } = $props();
</script>

<main>
  <h1>Articles from Drupal</h1>
  {#if data.error}
    <p class="error">{data.error}</p>
  {:else if data.articles.length === 0}
    <p>No articles yet. Create one in Drupal.</p>
  {/if}
  {#each data.articles as a (a.id)}
    <article>
      <h2>{a.title}</h2>
      <time datetime={a.created}>{a.created.slice(0, 10)}</time>
      <p>{a.excerpt}</p>
    </article>
  {/each}
</main>
