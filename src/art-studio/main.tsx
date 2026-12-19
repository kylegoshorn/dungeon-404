// Public artwork-only bundle: no server actions, database, auth or student records.
import {createRoot} from 'react-dom/client'
import {ArtReviewGallery} from '@/components/art-review-gallery'
import '@/app/globals.css'
import '@/app/system.css'
const root=document.getElementById('art-review-root')
if(root)createRoot(root).render(<ArtReviewGallery/> )
