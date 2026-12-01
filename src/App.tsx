import { RouterProvider, createHashRouter } from 'react-router'
import { Splash } from './components/Splash'
import { RulesHost } from './components/RulesPanel'
import { Updates } from './components/Updates'
import { JoinPage } from './share/JoinPage'
import { ShareSync } from './share/ShareSync'
import { IncomingCall } from './share/IncomingCall'
import { EncounterPage } from './gm/EncounterPage'
import { CampaignPage, SharedSheetPage } from './gm/Campaigns'
import { GmHome } from './gm/GmHome'
import { RulesPage } from './gm/RulesPage'
import { BookViewer } from './pages/BookViewer'
import { CharacterList } from './pages/CharacterList'
import { Library } from './pages/Library'
import { StorePage } from './store/StorePage'
import { BuildTab } from './pages/character/BuildTab'
import { CharacterPage } from './pages/character/CharacterPage'
import { EditTab } from './pages/character/EditTab'
import { KarmaTab } from './pages/character/KarmaTab'
import { PlayMoved } from './pages/character/PlayMoved'
import { PlayerCampaignPage } from './pages/campaign/PlayerCampaignPage'
import { SheetTab } from './pages/character/SheetTab'
import { WizardTab } from './pages/character/WizardTab'

// Hash routing works on any static host without server rewrite rules.
const router = createHashRouter([
  { path: '/', element: <CharacterList /> },
  { path: '/library', element: <Library /> },
  { path: '/store', element: <StorePage /> },
  { path: '/book/:bookId', element: <BookViewer /> },
  { path: '/gm', element: <GmHome /> },
  { path: '/gm/:id', element: <EncounterPage /> },
  { path: '/gm/campaign/:id', element: <CampaignPage /> },
  { path: '/gm/sheet/:key', element: <SharedSheetPage />, children: [{ index: true, element: <SheetTab /> }] },
  { path: '/join', element: <JoinPage /> },
  { path: '/campaign/:id', element: <PlayerCampaignPage /> },
  { path: '/rules', element: <RulesPage /> },
  {
    path: '/character/:id',
    element: <CharacterPage />,
    children: [
      { index: true, element: <SheetTab /> },
      { path: 'edit', element: <EditTab /> },
      { path: 'build', element: <BuildTab /> },
      { path: 'wizard', element: <WizardTab /> },
      // Play happens in campaigns now; old links go there.
      { path: 'play', element: <PlayMoved /> },
      { path: 'karma', element: <KarmaTab /> },
    ],
  },
])

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      <RulesHost />
      <ShareSync />
      <IncomingCall />
      <Splash />
      <div className="print:hidden">
        <Updates />
      </div>
    </>
  )
}
