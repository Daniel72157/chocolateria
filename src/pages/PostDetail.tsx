import { Link, useParams } from 'react-router-dom';
import Seo from '../components/ui/Seo';
import PostCard from '../components/forum/PostCard';
import Comments from '../components/forum/Comments';
import Skeleton from '../components/ui/Skeleton';
import { usePost } from '../hooks/usePosts';
import NotFound from './NotFound';

export default function PostDetail() {
  const { id } = useParams();
  const { data: post, isLoading, isError } = usePost(id);
  if (isError) return <NotFound />;
  const back = post?.kind === 'entrevista' ? { to: '/blog?tab=entrevistas', label: 'Volver a las entrevistas' }
    : post?.kind === 'video' ? { to: '/videos', label: 'Volver a los videos' } : { to: '/blog', label: 'Volver al blog' };
  return (
    <div className="wrap py-10 md:py-16">
      <div className={`mx-auto ${post?.video_url ? 'max-w-[960px]' : 'max-w-[680px]'}`}>
        <Link to={back.to} className="mb-5 inline-block font-semibold underline">← {back.label}</Link>
        {isLoading || !post ? <Skeleton className="h-80" /> : (
          <>
            <Seo title={post.title ?? `Publicación · ${post.body?.slice(0, 50) ?? 'Blog'}`} description={post.body?.slice(0, 150)} path={`/blog/${post.id}`} image={post.post_media[0]?.url} />
            {!post.title && <h1 className="sr-only">Entrada del blog</h1>}
            <PostCard post={post} full />
            <Comments postId={post.id} comments={post.comments} allow={post.allow_comments !== false} />
          </>
        )}
      </div>
    </div>
  );
}
