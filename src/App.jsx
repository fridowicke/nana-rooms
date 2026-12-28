import React, { createContext, useContext, useState, Suspense, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Canvas, useFrame, useThree, useLoader } from '@react-three/fiber'
import { OrbitControls, Stage, Html, KeyboardControls, useKeyboardControls } from '@react-three/drei'
import * as THREE from 'three'
import { ROOM_DOUBLE_SIDED } from './scanPicker.js'
import { HiddenObjectGame, HiddenObjectScene } from './hiddenObjects.jsx'
import ArchiveMap from './ArchiveMap.jsx'
import ResearchMap from './ResearchMap.jsx'
import { AboutLayoutCanvas, useAboutLayout, isAboutEditMode } from './aboutLayout.jsx'
import { ExhibitionLayoutMain, useExhibitionLayouts } from './exhibitionLayout.jsx'
import { ROOM_FILES, getHomeAssetUrl, getRoomAssetUrl, roomPreloadPlan, modelPreloader, RoomAssetLoader, canPrepareRooms, releaseModelGpu } from './roomAssets.js'
import { TOUCH_QUERY, TOUCH_MOBILE_VIEWPORT_WIDTH } from './mobileLayout.js'
import { createGpuRoomCache } from './gpuRoomCache.js'
import { perspectiveFitDistance } from './cameraFit.js'

const keyboardMap = [
  { name: 'forward', keys: ['ArrowUp', 'w', 'W'] },
  { name: 'backward', keys: ['ArrowDown', 's', 'S'] },
  { name: 'left', keys: ['ArrowLeft', 'a', 'A'] },
  { name: 'right', keys: ['ArrowRight', 'd', 'D'] },
]

const clampValue = (value, min, max) => Math.min(Math.max(value, min), max)

const LANDING_CAMERA_POSITION = [-0.55, 0.24, 0.48]
const DEFAULT_CAMERA_TARGET = [0, 0, 0]
const ROOM_CAMERA_DEFAULTS = [
  {
    position: [0.581, 0.731, -0.849],
    target: [0.675, 0.381, -1.095],
  },
  {
    position: [-0.494, 0.854, -1.423],
    target: [1.119, 0.027, -1.104],
  },
  {
    position: [0.060, -0.227, 0.230],
    target: [0.049, -0.253, 0.150],
  },
  {
    position: [-0.509, 1.244, -0.583],
    target: [-0.607, 0.029, -0.652],
  },
  {
    position: [-0.04, 1.55, 2.25],
    target: [-0.04, 1.05, 0.25],
  },
  {
    position: [0.27, 1.55, 2.15],
    target: [0.27, 1.08, -0.06],
  },
  {
    position: [-0.13, 0.45, 2.6],
    target: [-0.13, -0.25, 0.16],
  },
  {
    position: [-3.08, 0.5, -0.11],
    target: [-0.08, -0.2, -0.11],
  },
  {
    position: [-0.44, 0.5, -3.09],
    target: [-0.44, -0.2, -0.09],
  },
  {
    position: [-2.94, 0.5, 0.05],
    target: [-0.14, -0.2, 0.05],
  },
  {
    position: [0.06, 0.5, -3.14],
    target: [0.06, -0.2, 0.06],
  },
]
const CONTACT_EMAIL = 'shelestvetrovki@gmail.com'
const CV_URL = 'https://docs.google.com/document/d/1VH0PZsOzxVn9IuuzZgf_y74OQ4W5b1L8vAyQHMuTyfs/edit?tab=t.0'
const HOME_TITLE = 'shelestvetrovki'
const PREVIEW_FILENAME = 'shelestvetrovki.mp4'
const HOME_HASH = '#home'
const HOUSE_HASH = '#house'
const HOME_EDITOR_HASH = '#home-editor'
const HOME_EDITOR_ENABLED = false
const ABOUT_HASH = '#about'
const ROOM_HASH_PREFIX = 'room-'
const FOLDER_HASH_PREFIX = 'folder-'
const FOLDER_LIGHTBOX_HASH_SEGMENT = 'image'
const MAC_LIGHT_FONT_STACK = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const ARIAL_FONT_STACK = '"Helvetica Neue", Helvetica, Arial, sans-serif'
const HOME_PREVIEW_VIDEO = 'assets/shelestvetrovki-scan-web.mp4'
const HOME_WELCOME_GIF = 'assets/home-welcome.gif'
const NEXT_DOOR_GIF = 'assets/next-door.gif'
const GO_BACK_GIF = 'assets/go-back.gif'
const ABOUT_HOME_GIF = new URL('../target/gifs/navigation buttons/home.gif', import.meta.url).href
const CURSOR_TRAIL_GIFS = [
  new URL('../target/cursor/sparkle_a.gif', import.meta.url).href,
  new URL('../target/cursor/sparkle_b.gif', import.meta.url).href,
  new URL('../target/cursor/sparkle_c.gif', import.meta.url).href,
  new URL('../target/cursor/sparkle_d.gif', import.meta.url).href,
  new URL('../target/cursor/sparkle_e.gif', import.meta.url).href,
  new URL('../target/cursor/sparkle_f.gif', import.meta.url).href,
  new URL('../target/cursor/sparkle_g.gif', import.meta.url).href,
  new URL('../target/cursor/sparkle_h.gif', import.meta.url).href,
]
const CURSOR_CLICK_GIF = new URL('../target/cursor/sparkle_click.gif', import.meta.url).href
const MAIN_KEY_CURSOR_URL = '/assets/cursors/key-main-aligned.png'
const ROOM_KEY_CURSOR_URLS = [
  'assets/cursors/key-room-1-aligned.png',
  'assets/cursors/key-room-2-aligned.png',
  'assets/cursors/key-room-3-hover-aligned.png',
  'assets/cursors/key-room-4-hover-aligned.png',
]
const CURSOR_TRAIL_LIFETIME_MS = 850
const CURSOR_CLICK_LIFETIME_MS = 700
const CURSOR_TRAIL_MIN_DISTANCE = 14
const CURSOR_TRAIL_MIN_INTERVAL_MS = 24
const LOADING_SPARKLE_LIFETIME_MS = 1750
const LOADING_SPARKLE_INTERVAL_MS = 42
const LOADING_SPARKLE_BURST_COUNT = 18
const LOADING_SPARKLE_MAX_COUNT = 420
const LOADING_SPARKLE_INITIAL_WAVES = 14
const HOME_HEADER_TOP = 24
const PREVIEW_WINDOW_TOP = 190
const DOOR_OCCLUSION_CLEARANCE = 0.04
const MAIN_KEY_CURSOR_HOTSPOT = '28 24'
const HOME_EDITOR_STORAGE_KEY = 'nana-home-editor-state'
const FOLDER_DRAG_THRESHOLD_PX = 4
const DEFAULT_ABOUT_HTML = `shelestvetrovki is a Ukrainian-born, Tokyo-based media artist and filmmaker. She is the co-founder of <a href="https://localgr0up.com/" target="_blank" rel="noreferrer">local.group</a>, a Ukrainian art collective and print publication that curates exhibitions and fundraisers worldwide through a post-internet lens. In 2023, following the full-scale invasion of Ukraine, she received a research scholarship in Media Arts at Tama Art University. Her practice probes the merging of the digital and physical realms, treating it as both material and method. Her work examines the algorithmic systems of the internet through the semiotics of their architecture. Working with the interface as medium and canvas, she approaches attention-based validation as a form of psycho-social research, studies memes as digital folklore, and treats social platforms as personified entities, each sustained by its own egregore. She brings all of this together through mixed-media moving image as a means of creating new forms of interactive multimedia art. Her current project, she is so hot i wanna clean her room, has been exhibited at the National Library in Milan with PhotoVogue, received an award at Festival Panoramic in Barcelona, and been featured by PHMuseum, PhotoVogue Global, SABUKARU and others. She is currently developing a feature-length desktop documentary on Ukrainian Gen Z identity in the time of cyberwar and the digital spirituality that emerges from it.`
const ABOUT_BASE_URL = 'http://shelestvetrovki.com/'
const ABOUT_HOME_TAB = { id: 'about', label: 'About', address: `${ABOUT_BASE_URL}about`, kind: 'about' }

const SONGS = [
  { title: 'Hysterical Love Project', artist: 'Motion Ward', src: 'assets/music/song1.mp3' },
  { title: 'oral', artist: 'björk ft. rosalía', src: 'assets/music/song2.m4a' },
  { title: 'love again', artist: 'DJ LOSTBOI x Young Thug', src: 'assets/music/song3.mp3' },
]
const DIARY_PHOTO_MODULES = import.meta.glob('../target/diary photos/*.{jpeg,jpg,png,webp}', { eager: true, import: 'default' })
const DIARY_PHOTOS = Object.entries(DIARY_PHOTO_MODULES)
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([path, src], index) => {
    const filename = path.split('/').pop() ?? `entry-${index + 1}`
    const stem = filename.replace(/\.[^.]+$/, '')
    return {
      src,
      alt: `Diary photo ${index + 1}`,
      label: stem.replace(/_/g, ' '),
    }
  })
const EXHIBITION_IMAGE_MODULES = import.meta.glob('../target/exhibitions/**/*.{jpeg,jpg,jpg_,png,webp,JPEG,JPG,PNG,WEBP}', { eager: true, query: '?url', import: 'default' })
const EXHIBITION_VIDEO_MODULES = import.meta.glob('../target/exhibitions/**/*.{mov,mp4,webm,MOV,MP4,WEBM}', { eager: true, query: '?url', import: 'default' })
const OPEN_ARCHIVE_IMAGE_MODULES = import.meta.glob('../target/open collective archive/**/*.{jpeg,jpg,png,webp,gif,JPEG,JPG,PNG,WEBP,GIF}', { eager: true, query: '?url', import: 'default' })
const OPEN_ARCHIVE_THUMB_MODULES = import.meta.glob('../target/open collective archive thumbnails/**/*.jpg', { eager: true, query: '?url', import: 'default' })
// mid-size copies (560 px) for the room photos that pop up over the archive diagram
const OPEN_ARCHIVE_POPUP_MODULES = import.meta.glob('../target/open collective archive popups/**/*.jpg', { eager: true, query: '?url', import: 'default' })
const EXHIBITIONS = [
  {
    id: 'women-by-women',
    title: 'Women by Women',
    year: '2026',
    dates: '1 March - 8 March 2026',
    venue: 'PhotoVogue',
    location: 'Biblioteca Nazionale Braidense',
    description: [
      'The 10th edition of the PhotoVogue Festival.',
      'Girlhood: Fantasy and the Inner Life — A panel talk between Anastasiia Pischanska, Laura Pelissier, and Lean Lui, moderated by Francesca Faccani.',
      'The PhotoVogue Women by Women global open call shortlist features 150 photographers, selected from nearly 100,000 submissions across 149 countries, the festival showcasing contemporary female gaze.',
      'This panel explores girlhood as an inner, emotional landscape where identity is imagined, tested, and continuously reshaped. Moving between fiction, collaboration, performance, and projection, the artists treat girlhood not simply as an age or phase, but as a space of thought, desire, and imagination. Through images that move between reality and construction, intimacy and performance, the works reflect on how young women negotiate visibility, authorship, and self-definition from the inside out.',
      'March 1st to 4th, 2026 at Biblioteca Nazionale Braidense, Milan.',
    ],
    links: [
      { url: 'https://www.vogue.com/article/pvf-2026-conversations-girlhood-fantasy-and-the-inner-life', label: 'Vogue: Conversations on Girlhood, Fantasy, and the Inner Life' },
    ],
    imageFolder: 'Women on Women',
  },
  {
    id: 'bed-doesnt-ask-questions',
    title: "Bed doesn't ask questions",
    year: '2025',
    venue: 'Festival Panoramic',
    location: 'Barcelona, Spain',
    caption: '6x3m digital print, 2025.',
    description: [
      "Chantal Akerman, Anne Glassner, Naked Space, shelestvetrovki.",
      "Curated by Estela Ortiz & Juan Evaristo Valls Boix.",
      "The exhibition reflects on rest, centering on the bed and the private room, taking Chantal Akerman's La chambre as its point of departure. Through a dialogue between artistic works and memetic expressions from recent years, this group show explores which bodies have access to rest and highlights the public dimension of practices that, at first glance, appear to be private.",
      'In the contemporary world, the imperatives of work infiltrate our beds and encroach upon our intimacy, while idleness and pause too often remain privileges accessible to only a few. For this reason, a sleeping body today stands as a radical image of freedom--yet also the most elusive: the embrace of time without purpose.',
    ],
    links: [
      { url: 'https://festivalpanoramic.cat/en/project/panoramic-review-2025/', label: 'Festival Panoramic' },
    ],
    imageFolder: 'Bed Doesn_t Ask Questions - Panoramic Photo Festival Barcelona',
  },


  {
    id: 'bezzvuchnodohlukhoty',
    title: 'bezzvuchnodohlukhoty',
    year: '2023',
    venue: 'Kyiv National Academy of Arts',
    location: 'Kyiv, Ukraine',
    description: [
      'Group exhibition at the National Academy of Fine Arts.',
    ],
    links: [],
    imageFolder: 'Kyiv National Academy of Arts',
  },
  {
    id: 'tama-art-university-installation',
    title: 'I miss my pre-internet brain',
    year: '2023',
    venue: 'Tama Art University',
    location: 'Tokyo, Japan',
    description: [
      'Choreography and Direction: Anastasiia Pishchanska',
      'Technical Direction and Programming: Naoto Hieda',
      'Performance Artists: Ako Suzuki, Rei Hatsuna, Fuku Naoto, Mame',
      'This multimedia installative performance explores a symbiotic interaction between human bodies and technology. Through a synthesis of the virtual and the real, the performers\' movements and choreography are captured live via a Kinect camera, then processed using TouchDesigner to generate 3D animations and programmed movement recognition. These elements are converted into dynamic visual reflections projected onto the stage, creating a collaborative duo that bridges the physical and digital realms.',
      'The performance references the internet culture phenomenon of the NPC (Non-Player Character)—entities typically overseen by a gamemaster in tabletop role-playing games rather than controlled by a live player. Within this piece, each character symbolizes an imaginary post-internet culture, reflecting its distinct philosophical, political, and ontological values.',
    ],
    links: [],
    imageFolder: 'Tama Art University 2023',
  },
]
const EXHIBITION_IMAGES_BY_FOLDER = Object.entries(EXHIBITION_IMAGE_MODULES).reduce((collection, [path, src], index) => {
  const normalizedPath = path.replace(/\\/g, '/')
  const segments = normalizedPath.split('/')
  const folderName = segments[segments.length - 2] ?? 'exhibition'
  const filename = segments[segments.length - 1] ?? `image-${index + 1}`
  const stem = filename.replace(/\.[^.]+$/, '')

  if (!collection.has(folderName)) {
    collection.set(folderName, [])
  }

  collection.get(folderName).push({
    src,
    alt: '',
    sortKey: filename,
  })

  return collection
}, new Map())

EXHIBITION_IMAGES_BY_FOLDER.forEach((images) => {
  images.sort((a, b) => a.sortKey.localeCompare(b.sortKey, undefined, { numeric: true }))
})

const EXHIBITION_VIDEOS_BY_FOLDER = Object.entries(EXHIBITION_VIDEO_MODULES).reduce((collection, [path, src], index) => {
  const normalizedPath = path.replace(/\\/g, '/')
  const segments = normalizedPath.split('/')
  const folderName = segments[segments.length - 2] ?? 'exhibition'
  const filename = segments[segments.length - 1] ?? `video-${index + 1}`
  const stem = filename.replace(/\.[^.]+$/, '')

  if (!collection.has(folderName)) {
    collection.set(folderName, [])
  }

  collection.get(folderName).push({
    src,
    title: stem.replace(/[_-]/g, ' '),
    sortKey: filename,
  })

  return collection
}, new Map())

EXHIBITION_VIDEOS_BY_FOLDER.forEach((videos) => {
  videos.sort((a, b) => a.sortKey.localeCompare(b.sortKey, undefined, { numeric: true }))
})

function getStableNumber(value) {
  return Array.from(value).reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 1), 0)
}

function getOpenArchiveAssetKey(path) {
  const normalizedPath = path.replace(/\\/g, '/')
  const segments = normalizedPath.split('/')
  const filename = segments[segments.length - 1] ?? ''
  const page = segments[segments.length - 2] ?? 'open archive'
  const stem = filename.replace(/\.[^.]+$/, '')
  return `${page}/${stem}`
}

const OPEN_ARCHIVE_THUMBS_BY_KEY = new Map(
  Object.entries(OPEN_ARCHIVE_THUMB_MODULES).map(([path, src]) => [getOpenArchiveAssetKey(path), src])
)

const OPEN_ARCHIVE_POPUPS_BY_KEY = new Map(
  Object.entries(OPEN_ARCHIVE_POPUP_MODULES).map(([path, src]) => [getOpenArchiveAssetKey(path), src])
)

const OPEN_ARCHIVE_IMAGES = Object.entries(OPEN_ARCHIVE_IMAGE_MODULES)
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([path, src], index) => {
    const normalizedPath = path.replace(/\\/g, '/')
    const segments = normalizedPath.split('/')
    const filename = segments[segments.length - 1] ?? `archive-${index + 1}`
    const page = segments[segments.length - 2] ?? 'open archive'
    const stem = filename.replace(/\.[^.]+$/, '')
    const assetKey = getOpenArchiveAssetKey(path)
    return {
      src,
      thumbSrc: OPEN_ARCHIVE_THUMBS_BY_KEY.get(assetKey) ?? src,
      popupSrc: OPEN_ARCHIVE_POPUPS_BY_KEY.get(assetKey),
      alt: stem.replace(/[_-]/g, ' '),
      filename,
      page,
      seed: getStableNumber(`${page}/${filename}`),
    }
  })

const CURATION_PROJECTS = [
  {
    id: 'spilkaparis-local-group',
    title: 'SpilkaParis × Local Group',
    year: '2025',
    curatedBy: 'Anastasiia Pishchanska and Maxime Forest',
    venue: 'Kolektiv Cité Radieuse',
    location: "Le Corbusier's Cité Radieuse, Marseille, France",
    description: [
      'Two-day screening programme of Ukrainian moving image, curated by Anastasiia Pishchanska / LOCAL GROUP and presented at Kolektiv Cité Radieuse alongside Yelena Yemchuk\'s exhibition. The programme brought together works by Ukrainian filmmakers and media artists, focusing on contemporary moving-image practices emerging from Ukraine and its diaspora.',
    ],
    links: [
      { url: 'https://www.instagram.com/p/DLiPmNXoxwA/', label: 'Instagram' },
    ],
    imageFolder: '2025   SpilkaParis x Local Group, Kolektiv Radieuse, Le Corbusier\u2019s Cité Radieuse, Marseille, France',
  },
  {
    id: 'localstickerbook-domicile',
    title: 'Localstickerbook, Films fundraiser',
    year: '2024',
    venue: 'Domicile Gallery',
    location: 'Tokyo, Japan',
    description: [
      'Films fundraiser and screening with Localstickerbook.',
    ],
    links: [],
  },
  {
    id: 'mom-post-internet-is-not-a-phase',
    title: 'MOM, POST-INTERNET IS NOT A PHASE ;(',
    year: '2024',
    venue: 'Okay Initiative Space',
    location: 'Athens, Greece',
    description: [
      'NOISTRUCT, CÁRPATOS, ZORKKKKKA, GAARA collective, LEO ADEF, CHRIS ECHO, SHELESTVETROVKI, P0BREDIABLA',
      'Curated by Yan Tashtoush.',
      '"MOM, post-internet is not a phase ;(" is a group exhibition exploring the shifting relationship between humans and our digital landscapes amidst visceral cry against the erasure of lives, bombed-out cities and abandoned homes in a global apathy that watches wars unfold, as entire populations are reduced to digital fragments, while the cries for justice are drowned by the endless cycle of "click, scroll, refresh."',
    ],
    links: [
      { url: 'https://www.kubaparis.com/submission/469655', label: 'Kuba Paris: MOM, POST-INTERNET IS NOT A PHASE ;(' },
    ],
    imageFolder: 'MOM, POST-INTERNET IS NOT A PHASE _(',
  },
  {
    id: 'localstickerbook-datsuijo',
    title: 'Localstickerbook, Films Fundraiser',
    year: '2024',
    venue: 'Datsuijo Gallery',
    location: 'Tokyo, Japan',
    description: [
      'Films fundraiser with Localstickerbook.',
    ],
    links: [],
  },
]

const FOLDER_DEFINITIONS = [
  {
    id: 'cv',
    label: 'cv',
    title: 'CV',
    externalUrl: CV_URL,
    bio: {
      name: 'SHELESTVETROVKI',
      born: 'Born Anastasiia Pishchanska, 2000, Odesa Ukraine',
      lives: 'Lives and works in Tokyo, Japan',
    },
    sections: [
      {
        heading: 'EDUCATION',
        entries: [
          { year: '2023 – 2024', item: 'Research Program, Media Arts; Dance&Performance, Tama Art University, Tokyo, Japan' },
          { year: '2018 – 2022', item: 'B.F.A, Filmmaking and Screenwriting, International Humanitarian University, Odesa Ukraine' },
          { year: '2005 – 2013', item: 'Diploma of Odesa Ballet Choreographic School, Odesa, Ukraine' },
        ],
      },
      {
        heading: 'CERTIFICATIONS',
        entries: [
          { year: '2021', item: 'Erasmus+ Producers Film Industry Leaders Lab, Warsaw, Poland' },
        ],
      },
      {
        heading: 'SELECTED GROUP EXHIBITIONS',
        entries: [
          { year: '2026', item: 'Women by Women, PhotoVogue, Biblioteca Nazionale Braidense, Milan, Italy' },
          { year: '2025', item: "Bed doesn't ask questions, PanoramicFestival, Barcelona, Spain" },
          { year: '', item: 'Localstickerbook, Tokyo Art Book Fair, Tokyo, Japan' },
          { year: '', item: "SpilkaParis × Local Group (Curator), Kolektiv Cité Radieuse, Marseille, France" },
          { year: '2024', item: 'MOM, POST-INTERNET IS NOT A PHASE ;(, Okay Space Gallery, Athens, Greece' },
          { year: '', item: 'Book Exhibition, UNTITLED SPACE, Tokyo, Japan' },
          { year: '2023', item: 'bezzvuchnodohlukhoty, National Academy of Fine Arts, Kyiv, Ukraine' },
          { year: '', item: 'Multimedia interactive installation, Tama Art University Tokyo, Japan' },
          { year: '', item: 'Svitlo x Moya Ridna, Photo Fundraising, Maison France-Montréal, Montreal, Québec' },
        ],
      },
      {
        heading: 'AWARDS HONORS RESIDENCIES',
        entries: [
          { year: '2026', item: 'Women By Women Shortlist, PhotoVogue Global' },
          { year: '2025', item: 'Grantee, Media Arts, PanoramicFestival, Barcelona, Spain' },
          { year: '2023 – 2026', item: 'Grantee, Artist at Risk Program, Nippon Foundation, Tokyo, Japan' },
          { year: '2023', item: 'MEXT Scholarship, Media Arts, Research Program, Tama Art University, Tokyo, Japan' },
        ],
      },
    ],
  },
  {
    id: 'press',
    label: 'press',
    title: 'Press',
    sections: [
      {
        heading: '2026',
        links: [
          { url: 'https://www.nme.com/the-cover/akriila-17-08-2026-3963059', label: 'NME Magazine: Akriila cites "She Is So Hot I Wanna Clean Her Room" as inspiration for her new album' },
          { url: 'https://www.vogue.com/article/a-project-about-gen-z-youth-in-ukraine?fbclid=PAdGRleAQpBMlleHRuA2FlbQIxMQBzcnRjBmFwcF9pZA8xMjQwMjQ1NzQyODc0MTQAAadkgc9wIQkccTcXOcbHOOxd4wWiCWSpJvO0sIrSnEJ86m0lLWdtYe7iTQ3YNQ_aem_W62CPaBczjId_yDnCjozuQ', label: 'Photo Vogue: Ukrainian Gen Z Adolescence' },
          { url: 'https://www.vogue.com/article/women-by-women-the-shortlist', label: 'PhotoVogue Global, Women by Women Shortlist' },
          { url: 'https://queerwararchive.com/2026/02/18/shelest-vetrovki-anastasiia-pischanska-gen-z/', label: 'Queer War Archive: Ukrainian Gen Z Youth' },
        ],
      },
      {
        heading: '2025',
        links: [
          { url: 'https://festivalpanoramic.cat/en/project/panoramic-review-2025/', label: "Festival Panoramic: Bed Doesn't Ask Questions 2025" },
        ],
      },
      {
        heading: '2024',
        links: [
          { url: 'https://www.yokogaomag.com/editorial/shes-so-hot-i-wanna-clean-her-room-shelestvetrovki', label: "Yokogao Mag: She's So Hot I Wanna Clean Her Room" },

          { url: 'https://www.kubaparis.com/submission/469655', label: 'Kuba Paris: MOM, POST-INTERNET IS NOT A PHASE ;(' },
          { url: 'https://becoming.press/dialogues-on-corecore', label: 'Becoming Press: Dialogues on CoreCore' },
          { url: 'https://www.instagram.com/p/DDmLc2Th1PV/', label: 'SABUKARU JAPAN' },
        ],
      },

    ],
  },
  {
    id: 'writing',
    label: 'writing',
    title: 'Writing',
    sections: [
      {
        heading: '2026',
        links: [
          { url: 'https://substack.com/@shelestvetrovki/note/p-194245632?utm_source=notes-share-action&r=33oaqu', label: 'Substack: and another fig was a girl wearing nipple patches', image: 'assets/another-fig-cover.jpg', iconLabel: 'and another fig was a girl wearing nipple patches' },
        ],
      },
      {
        heading: '2025',
        links: [
          { url: 'https://readellion.com/product/lexiconofnature/', label: 'Readellion Publishing: Spiritual Ecocides, Lexicon Of Nature, LocalGroup', image: 'assets/lexicon-new-1600x1600.webp', iconLabel: 'Readellion Publishing: Spiritual Ecocides, Lexicon Of Nature, LocalGroup' },
        ],
      },
      {
        heading: '2024',
        links: [
          { url: 'https://becoming.press/dialogues-on-corecore', label: 'Becoming Press Publishing: Dialogues on CoreCore & the Contemporary Online Avant-Garde', image: 'assets/05A_-CoreCore-front_.png', iconLabel: 'Dialogues on CoreCore & the Contemporary Online Avant-Garde (2024)' },
          { url: 'https://substack.com/@shelestvetrovki/p-151684169', label: 'Substack: notes on being unemployed (in a spiritual way)', image: 'assets/notes-unemployed-cover.jpg', iconLabel: 'notes on being unemployed (in a spiritual way)' },
        ],
      },
    ],
  },
  {
    id: 'filmmaking',
    label: 'curation',
    title: 'Curation',
    sections: [

      {
        heading: 'CURATING',
        entries: [
          { year: '2025', item: 'Localstickerbook, Films fundraiser, Domicile Gallery, Tokyo, Japan', url: 'https://www.instagram.com/p/DF5DwVPiRwL/' },
          { year: '2025', item: 'OpenSecret x Localstickerbook, Internet Cinema, Untitled Space Gallery, Tokyo, Japan', url: 'https://www.ultra.art/p/the-fourth-secret-of-internet-cinema' },
          { year: '2024', item: 'Localstickerbook, Films Fundraiser, Datsuijo Gallery, Tokyo, Japan', url: 'https://datsuijo.com/' },
          { year: '2022', item: 'Localstickerbook, Experimental Film Screening, Filaret 16, Bucharest, Romania', url: 'https://www.facebook.com/Filaret16DiY/' },
        ],
      },
    ],
  },
  {
    id: 'exhibitions',
    label: 'selected exhibitions',
    title: 'Selected Exhibitions',
    sections: [],
  },
  {
    id: 'submit-room',
    label: 'submit room',
    title: 'Submit Room',
    sections: [],
  },
  {
    id: 'diary',
    label: 'diary',
    title: 'Diary',
    sections: [],
  },
  {
    id: 'open-collective-archive',
    label: '3D bedrooms wikipedia',
    title: '3D Bedrooms Wikipedia',
    sections: [],
  },
  // — new folders —
  {
    id: 'research',
    label: 'research',
    title: 'Research',
    sections: [],
  },
  {
    id: 'local-group',
    label: 'local group',
    title: 'Local Group',
    sections: [],
  },
  {
    id: 'she-is-so-hot',
    label: 'she is so hot i wanna clean her room',
    title: 'she is so hot i wanna clean her room',
    // Drop a GIF at public/assets/folder-she-is-so-hot.gif to replace the folder icon; until the
    // file exists the default icon is used.
    icon: 'assets/folder-she-is-so-hot.gif',
    sections: [],
  },
  {
    id: 'dollhouse',
    label: 'dollhouse makeover game',
    title: 'Dollhouse Makeover Game',
    // Nana's standalone game in public/dollhouse/, opened in the same tab
    pageUrl: `${import.meta.env.BASE_URL}dollhouse/`,
    sections: [],
  },
]
const DEFAULT_FOLDER_ICON = 'assets/folder-icon-macos.webp'
const FOLDER_MAP = new Map(FOLDER_DEFINITIONS.map((folder) => [folder.id, folder]))
const TONE_MAPPING_OPTIONS = [
  { value: 'none', label: 'None', threeValue: THREE.NoToneMapping },
  { value: 'linear', label: 'Linear', threeValue: THREE.LinearToneMapping },
  { value: 'reinhard', label: 'Reinhard', threeValue: THREE.ReinhardToneMapping },
  { value: 'cineon', label: 'Cineon', threeValue: THREE.CineonToneMapping },
  { value: 'aces', label: 'ACES', threeValue: THREE.ACESFilmicToneMapping },
  { value: 'agx', label: 'AgX', threeValue: THREE.AgXToneMapping },
  { value: 'neutral', label: 'Neutral', threeValue: THREE.NeutralToneMapping },
]
const DEFAULT_ROOM_RENDER_SETTINGS = {
  shadingMode: 'shadeless',
  toneMapping: 'linear',
  exposure: 1,
  environmentIntensity: 1.95,
  baseColorIntensity: 1,
  metalness: 0,
  roughness: 1,
  envMapIntensity: 1,
  opacity: 1,
  emissiveIntensity: 5,
  textureColorSpace: 'srgb',
  transparent: true,
  depthWrite: true,
  doubleSided: ROOM_DOUBLE_SIDED,
  flatShading: false,
  wireframe: false,
}
const ROOM_RENDER_VARIANTS = [
  {
    id: 'current',
    label: 'current',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0.05,
      zoomSpeed: 2.2,
      rotateSpeed: 0.4,
      panSpeed: 0.4,
      enablePan: true,
      dampingFactor: 0.05,
    },
  },
  {
    id: 'calm',
    label: 'calm',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0.025,
      enablePan: false,
      zoomSpeed: 0.85,
      rotateSpeed: 0.35,
      dampingFactor: 0.08,
      minDistance: 0.08,
      maxDistance: 3.8,
    },
  },
  {
    id: 'snappy',
    label: 'snappy',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0.085,
      enablePan: true,
      zoomSpeed: 2.8,
      rotateSpeed: 0.62,
      panSpeed: 0.55,
      dampingFactor: 0.035,
      minDistance: 0.06,
      maxDistance: 5,
    },
  },
  {
    id: 'orbit',
    label: 'orbit only',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0,
      enablePan: false,
      zoomSpeed: 0.75,
      rotateSpeed: 0.45,
      dampingFactor: 0.1,
      minDistance: 0.08,
      maxDistance: 3.8,
    },
  },
  {
    id: 'fixed',
    label: 'fixed target',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0.035,
      keyboardTargetMode: 'fixed',
      enablePan: false,
      zoomSpeed: 0.9,
      rotateSpeed: 0.42,
      dampingFactor: 0.08,
      minDistance: 0.08,
      maxDistance: 3.8,
    },
  },
  {
    id: 'slow',
    label: 'slow walk',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0.012,
      enablePan: true,
      zoomSpeed: 0.6,
      rotateSpeed: 0.32,
      panSpeed: 0.22,
      dampingFactor: 0.08,
      minDistance: 0.08,
      maxDistance: 3.8,
    },
  },
  {
    id: 'nozoom',
    label: 'no zoom',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0.03,
      enableZoom: false,
      enablePan: false,
      zoomSpeed: 0,
      rotateSpeed: 0.38,
      dampingFactor: 0.09,
    },
  },
  {
    id: 'fly',
    label: 'fly',
    settings: DEFAULT_ROOM_RENDER_SETTINGS,
    stageEnvironment: null,
    ambientLightIntensity: 0,
    controls: {
      moveSpeed: 0.032,
      keyboardAxis: 'view',
      enablePan: false,
      zoomSpeed: 0.8,
      rotateSpeed: 0.4,
      dampingFactor: 0.075,
      minDistance: 0.08,
      maxDistance: 4.2,
    },
  },
]
const DEFAULT_ROOM_RENDER_VARIANT = ROOM_RENDER_VARIANTS[0]
const ROOM_RENDER_VARIANT_MAP = new Map(ROOM_RENDER_VARIANTS.map((variant) => [variant.id, variant]))
const ROOM_RENDER_VARIANT_ALIASES = new Map([
  ['native', 'calm'],
  ['soft', 'orbit'],
  ['bright', 'slow'],
])
const CANVAS_GL_OPTIONS = { preserveDrawingBuffer: true }
const MOBILE_CANVAS_GL_OPTIONS = { preserveDrawingBuffer: true, antialias: false }

function buildCursorValue(cursorUrl, fallback = 'auto', hotspot = MAIN_KEY_CURSOR_HOTSPOT) {
  const cursorStack = [`url("${cursorUrl}") ${hotspot}`]
  cursorStack.push(fallback)
  return cursorStack.join(', ')
}

const MAIN_KEY_CURSOR = buildCursorValue(MAIN_KEY_CURSOR_URL, 'auto')
const DEFAULT_RESPONSIVE_STATE = {
  viewportWidth: 1440,
  viewportHeight: 900,
  isTouch: false,
  prefersReducedMotion: false,
}
function addMediaQueryListener(query, listener) {
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }

  query.addListener(listener)
  return () => query.removeListener(listener)
}

function readResponsiveState() {
  if (typeof window === 'undefined') {
    return DEFAULT_RESPONSIVE_STATE
  }

  const coarsePointerQuery = window.matchMedia(TOUCH_QUERY)
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

  return {
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    isTouch: coarsePointerQuery.matches,
    prefersReducedMotion: reducedMotionQuery.matches,
  }
}

// Desktop About page: below this window size (browser zoom shrinks it in CSS px, or a small window) the page is laid out
// at this size and scaled down uniformly, so it keeps its 100% look instead of overlapping or leaving the screen.
const DESKTOP_STAGE_MIN_WIDTH = 1280
const DESKTOP_STAGE_MIN_HEIGHT = 735
// scale = screen px per layout px; width/height = the layout size. Inside a scaled stage pointer coordinates must be
// divided by scale, and window.innerWidth/innerHeight replaced by width/height.
const DesktopStageContext = createContext(null)
function useDesktopStage() {
  const stage = useContext(DesktopStageContext)
  if (stage) return stage
  return { scale: 1, width: typeof window !== 'undefined' ? window.innerWidth : 1440, height: typeof window !== 'undefined' ? window.innerHeight : 900 }
}

function shouldUseMobileLayout({ viewportWidth, isTouch }) {
  // Development preview uses the real mobile layout without changing desktop zoom behavior.
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('mobilePreview') === '1') return true
  // A mouse or trackpad means a computer: always the desktop layout, which scales itself down when browser zoom
  // shrinks the window. (Chrome also shrinks window.screen when zoomed, so the screen size can't decide this.)
  return isTouch && viewportWidth < TOUCH_MOBILE_VIEWPORT_WIDTH
}

function readRoomRenderVariantFromUrl() {
  if (typeof window === 'undefined') {
    return {
      enabled: false,
      variant: DEFAULT_ROOM_RENDER_VARIANT,
    }
  }

  const params = new URLSearchParams(window.location.search)
  const requestedVariant = params.get('viewer') || params.get('roomViewer')
  const enabled = params.has('viewerVariants') || params.has('viewer') || params.has('roomViewer')
  const resolvedVariantId = ROOM_RENDER_VARIANT_ALIASES.get(requestedVariant) ?? requestedVariant
  const variant = ROOM_RENDER_VARIANT_MAP.get(resolvedVariantId) ?? DEFAULT_ROOM_RENDER_VARIANT

  return { enabled, variant }
}

function writeRoomRenderVariantToUrl(variantId) {
  if (typeof window === 'undefined') return

  const url = new URL(window.location.href)
  url.searchParams.set('viewer', variantId)
  url.searchParams.set('viewerVariants', '1')
  window.history.replaceState(window.history.state, '', url)
}

// Visible height without the phone's pinch-zoom: zooming in shrinks visualViewport.height, and laying the page out at
// that height squashed every block into one pile. The keyboard and browser bars still count (they don't change scale).
function unzoomedViewportHeight() {
  const vv = window.visualViewport
  return vv ? Math.round(vv.height * vv.scale) : window.innerHeight
}

// Phone pages Nana wants locked: pinch and double-tap zoom do nothing there (the main page, exhibitions, curation, she is so hot).
const ZOOM_LOCKED_FOLDER_IDS = new Set(['exhibitions', 'filmmaking', 'she-is-so-hot'])
function usePhoneZoomLock(locked) {
  useEffect(() => {
    if (!locked) return undefined
    const meta = document.querySelector('meta[name="viewport"]')
    const prevMeta = meta?.getAttribute('content')
    meta?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    const html = document.documentElement
    const prevTouchAction = html.style.touchAction
    html.style.touchAction = 'pan-x pan-y'
    // iOS Safari ignores user-scalable=no, so cancel its zoom gestures as well
    const cancel = (e) => e.preventDefault()
    const cancelPinch = (e) => { if (e.touches.length > 1) e.preventDefault() }
    document.addEventListener('gesturestart', cancel, { passive: false })
    document.addEventListener('gesturechange', cancel, { passive: false })
    document.addEventListener('touchmove', cancelPinch, { passive: false })
    return () => {
      if (meta && prevMeta) meta.setAttribute('content', prevMeta)
      html.style.touchAction = prevTouchAction
      document.removeEventListener('gesturestart', cancel)
      document.removeEventListener('gesturechange', cancel)
      document.removeEventListener('touchmove', cancelPinch)
    }
  }, [locked])
}

function useResponsiveShell() {
  const [responsiveState, setResponsiveState] = useState(readResponsiveState)

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const coarsePointerQuery = window.matchMedia(TOUCH_QUERY)
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    const updateResponsiveState = () => {
      setResponsiveState({
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        isTouch: coarsePointerQuery.matches,
        prefersReducedMotion: reducedMotionQuery.matches,
      })
    }

    updateResponsiveState()
    window.addEventListener('resize', updateResponsiveState)

    const detachCoarsePointerListener = addMediaQueryListener(coarsePointerQuery, updateResponsiveState)
    const detachReducedMotionListener = addMediaQueryListener(reducedMotionQuery, updateResponsiveState)

    return () => {
      window.removeEventListener('resize', updateResponsiveState)
      detachCoarsePointerListener()
      detachReducedMotionListener()
    }
  }, [])

  return responsiveState
}

function captureCurrentCanvasFrame() {
  if (typeof document === 'undefined') return null

  const canvas = document.querySelector('canvas')
  if (!canvas) return null

  try {
    const snapshot = document.createElement('canvas')
    snapshot.width = canvas.width
    snapshot.height = canvas.height
    snapshot.getContext('2d').drawImage(canvas, 0, 0)
    return snapshot
  } catch {
    return null
  }
}

const DOOR_LINKS = [
  {
    id: 'door4-inner',
    label: 'Door 4 Inner',
    roomIndex: 3,
    ignoreOcclusion: true,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[3], 'pointer'),
    corners: [
      [0.053, 0.121, -0.081],
      [-0.024, 0.118, -0.083],
      [-0.022, 0.003, -0.083],
      [0.049, 0.003, -0.082],
    ],
  },
  {
    id: 'door4-door',
    label: 'Door 4 Door',
    roomIndex: 3,
    ignoreOcclusion: true,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[3], 'pointer'),
    corners: [
      [0.033, 0.126, -0.133],
      [-0.024, 0.118, -0.083],
      [-0.022, 0.003, -0.083],
      [0.028, 0.003, -0.133],
    ],
  },
  {
    id: 'door3-inner',
    label: 'Door 3 Inner',
    roomIndex: 2,
    ignoreOcclusion: true,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[2], 'pointer'),
    corners: [
      [0.099, 0.131, 0.056],
      [0.102, 0.134, -0.02],
      [0.103, 0.002, -0.016],
      [0.106, 0.006, 0.053],
    ],
  },
  {
    id: 'door3-door',
    label: 'Door 3 Door',
    roomIndex: 2,
    ignoreOcclusion: true,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[2], 'pointer'),
    corners: [
      [0.15, 0.131, 0.031],
      [0.101, 0.134, -0.02],
      [0.103, 0.002, -0.016],
      [0.154, 0.006, 0.03],
    ],
  },
  {
    id: 'door2-inner',
    label: 'Door 2 Inner',
    roomIndex: 1,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[1], 'pointer'),
    corners: [
      [-0.103, 0.128, 0.108],
      [-0.032, 0.13, 0.11],
      [-0.034, 0.006, 0.113],
      [-0.104, 0.006, 0.106],
    ],
  },
  {
    id: 'door2-door',
    label: 'Door 2 Door',
    roomIndex: 1,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[1], 'pointer'),
    corners: [
      [-0.084, 0.128, 0.161],
      [-0.032, 0.13, 0.11],
      [-0.034, 0.006, 0.113],
      [-0.084, 0.006, 0.161],
    ],
  },
  {
    id: 'door1-inner',
    label: 'Door 1 Inner',
    roomIndex: 0,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[0], 'pointer'),
    corners: [
      [-0.126, 0.132, -0.027],
      [-0.131, 0.132, 0.046],
      [-0.138, 0.005, 0.047],
      [-0.133, 0.004, -0.025],
    ],
  },
  {
    id: 'door1-door',
    label: 'Door 1 Door',
    roomIndex: 0,
    cursor: buildCursorValue(ROOM_KEY_CURSOR_URLS[0], 'pointer'),
    corners: [
      [-0.162, 0.132, -0.019],
      [-0.131, 0.132, 0.046],
      [-0.138, 0.005, 0.047],
      [-0.166, 0.004, -0.018],
    ],
  },
]

function Model({ url, children, onLoaded, prepareScene }) {
  const { scene } = useLoader(RoomAssetLoader, url)
  const { gl, camera } = useThree()

  useLayoutEffect(() => {
    prepareScene?.(scene)
    gl.compile(scene, camera)
    if (onLoaded) onLoaded(scene)
  }, [camera, gl, onLoaded, prepareScene, scene])

  return <primitive object={scene}>{children}</primitive>
}

function prepareRoomNavigation(roomIndex, isMobileLayout = false) {
  const url = getRoomAssetUrl(roomIndex, isMobileLayout)
  modelPreloader.enter(url)
  modelPreloader.load(url).catch(() => {})
}

function GpuRoomPreparation({ roomIndex, prepareScene, cacheRef, isMobileLayout }) {
  const { gl, camera, scene, controls } = useThree()
  const preparationRef = useRef(prepareScene)
  preparationRef.current = prepareScene
  const lastInteraction = useRef(0)
  const cache = useMemo(() => createGpuRoomCache({
    prepare: (asset) => {
      preparationRef.current(asset.scene)
      const textures = new Set()
      asset.scene.traverse((object) => {
        if (!object.isMesh) return
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          for (const value of Object.values(material)) if (value?.isTexture) textures.add(value)
        }
      })
      for (const texture of textures) gl.initTexture(texture)
      // Start compilation during idle; avoid a polling promise surviving renderer disposal.
      gl.compile(asset.scene, camera, scene)
    },
    release: releaseModelGpu,
    canPrepare: () => !isMobileLayout && canPrepareRooms(),
    // Give camera motion, dragging and hover interactions time to settle before GPU work.
    requestIdle: (callback) => {
      const task = { timer: null, idle: null }
      const attempt = () => {
        const delay = 500 - (performance.now() - lastInteraction.current)
        if (delay > 0) { task.timer = window.setTimeout(attempt, delay); return }
        if (window.requestIdleCallback) task.idle = window.requestIdleCallback(callback)
        else task.timer = window.setTimeout(callback, 0)
      }
      task.timer = window.setTimeout(attempt, 500)
      return task
    },
    cancelIdle: (task) => { window.clearTimeout(task.timer); if (task.idle != null) window.cancelIdleCallback(task.idle) },
  }), [gl, camera, scene, isMobileLayout])
  useLayoutEffect(() => {
    cacheRef.current = cache
    const next = isMobileLayout ? null : getRoomAssetUrl((roomIndex + 1) % ROOM_FILES.length)
    cache.enter(getRoomAssetUrl(roomIndex, isMobileLayout), next)
    cache.target(next, modelPreloader.getCached(next))
  }, [cache, cacheRef, roomIndex, isMobileLayout])
  useLayoutEffect(() => {
    cache.setLimit(isMobileLayout || navigator.deviceMemory <= 4 ? 2 : 3)
  }, [cache, isMobileLayout])
  useEffect(() => {
    const unsubscribeCached = modelPreloader.onCached((url, asset) => cache.offer(url, asset))
    const unsubscribeIntent = modelPreloader.onIntent((url) => {
      // Home has its own renderer; preparing its graphics here would be discarded.
      if (url.startsWith('rooms/')) cache.target(url, modelPreloader.getCached(url))
    })
    const touch = () => { lastInteraction.current = performance.now() }
    const refresh = () => cache.refresh()
    const restore = () => cache.reset()
    const canvas = gl.domElement
    canvas.addEventListener('pointermove', touch)
    canvas.addEventListener('pointerdown', touch)
    canvas.addEventListener('webglcontextrestored', restore)
    window.addEventListener('keydown', touch)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    document.addEventListener('visibilitychange', refresh)
    navigator.connection?.addEventListener('change', refresh)
    return () => {
      unsubscribeCached(); unsubscribeIntent()
      canvas.removeEventListener('pointermove', touch)
      canvas.removeEventListener('pointerdown', touch)
      canvas.removeEventListener('webglcontextrestored', restore)
      window.removeEventListener('keydown', touch)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      document.removeEventListener('visibilitychange', refresh)
      navigator.connection?.removeEventListener('change', refresh)
      cache.dispose()
      if (cacheRef.current === cache) cacheRef.current = null
    }
  }, [cache, cacheRef, gl])
  useEffect(() => {
    const touch = () => { lastInteraction.current = performance.now() }
    controls?.addEventListener('change', touch)
    return () => controls?.removeEventListener('change', touch)
  }, [controls])
  return null
}

function RendererSettings({ toneMapping, exposure }) {
  const { gl, scene, invalidate } = useThree()

  useEffect(() => {
    const toneMappingMode = TONE_MAPPING_OPTIONS.find((option) => option.value === toneMapping)?.threeValue ?? THREE.NoToneMapping
    gl.toneMapping = toneMappingMode
    gl.toneMappingExposure = exposure
    gl.outputColorSpace = THREE.SRGBColorSpace
    scene.environmentIntensity = 1
    invalidate()
  }, [exposure, gl, scene, toneMapping, invalidate])

  return null
}

function isWithinDoorHitArea(object) {
  let current = object

  while (current) {
    if (current.userData?.isDoorHitArea) return true
    current = current.parent
  }

  return false
}

function applyRoomMaterialOverrides(sceneRoot, settings) {
  if (!sceneRoot) return

  const touchedMaterials = new Set()

  sceneRoot.traverse((child) => {
    if (!child?.isMesh || isWithinDoorHitArea(child)) return

    if (!child.userData.__roomOriginalMaterial) {
      child.userData.__roomOriginalMaterial = child.material
    }

    const originalMaterials = Array.isArray(child.userData.__roomOriginalMaterial)
      ? child.userData.__roomOriginalMaterial
      : [child.userData.__roomOriginalMaterial]

    const resolvedMaterials = originalMaterials.map((originalMaterial) => {
      if (!originalMaterial) return originalMaterial

      if (settings.shadingMode !== 'shadeless') {
        return originalMaterial
      }

      if (!originalMaterial.userData.__roomShadelessMaterial) {
        const basicMaterial = new THREE.MeshBasicMaterial()

        if (originalMaterial.color) basicMaterial.color.copy(originalMaterial.color)
        if (originalMaterial.map) basicMaterial.map = originalMaterial.map
        if (originalMaterial.alphaMap) basicMaterial.alphaMap = originalMaterial.alphaMap
        if (originalMaterial.transparent != null) basicMaterial.transparent = originalMaterial.transparent
        if (originalMaterial.opacity != null) basicMaterial.opacity = originalMaterial.opacity
        if (originalMaterial.side != null) basicMaterial.side = originalMaterial.side
        if (originalMaterial.wireframe != null) basicMaterial.wireframe = originalMaterial.wireframe

        originalMaterial.userData.__roomShadelessMaterial = basicMaterial
      }

      return originalMaterial.userData.__roomShadelessMaterial
    })

    child.material = Array.isArray(child.userData.__roomOriginalMaterial) ? resolvedMaterials : resolvedMaterials[0]

    const materials = Array.isArray(child.material) ? child.material : [child.material]
    materials.forEach((material) => {
      if (!material || touchedMaterials.has(material)) return
      touchedMaterials.add(material)

      if (!material.userData.__roomDefaults) {
        material.userData.__roomDefaults = {
          color: material.color?.clone?.() ?? null,
          metalness: material.metalness,
          roughness: material.roughness,
          envMapIntensity: material.envMapIntensity,
          opacity: material.opacity,
          emissiveIntensity: material.emissiveIntensity,
          transparent: material.transparent,
          depthWrite: material.depthWrite,
          side: material.side,
          flatShading: material.flatShading,
          wireframe: material.wireframe,
          mapColorSpace: material.map?.colorSpace,
        }
      }

      const defaults = material.userData.__roomDefaults
      const intensityColor = defaults.color?.clone?.() ?? new THREE.Color('#ffffff')
      intensityColor.multiplyScalar(settings.baseColorIntensity)
      const nextTransparent = settings.transparent || settings.opacity < 1
      const nextSide = settings.doubleSided ? THREE.DoubleSide : THREE.FrontSide
      const materialProgramChanged =
        material.transparent !== nextTransparent ||
        material.side !== nextSide ||
        material.flatShading !== settings.flatShading ||
        material.wireframe !== settings.wireframe

      if (material.color) material.color.copy(intensityColor)
      if (typeof material.metalness === 'number') material.metalness = settings.metalness
      if (typeof material.roughness === 'number') material.roughness = settings.roughness
      if (typeof material.envMapIntensity === 'number') material.envMapIntensity = settings.envMapIntensity
      if (typeof material.opacity === 'number') material.opacity = settings.opacity
      if (typeof material.emissiveIntensity === 'number') material.emissiveIntensity = settings.emissiveIntensity

      material.transparent = nextTransparent
      material.depthWrite = settings.depthWrite
      material.side = nextSide
      material.flatShading = settings.flatShading
      material.wireframe = settings.wireframe

      if (material.map) {
        const nextColorSpace = settings.textureColorSpace === 'linear' ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace
        if (material.map.colorSpace !== nextColorSpace) {
          material.map.colorSpace = nextColorSpace
          material.map.needsUpdate = true
        }
      }

      if (materialProgramChanged) {
        material.needsUpdate = true
      }
    })
  })
}

function parseRouteFromHash(hashValue) {
  const normalized = (hashValue || '').replace(/^#/, '')
  if (HOME_EDITOR_ENABLED && normalized === 'home-editor') {
    return { type: 'home-editor' }
  }

  if (normalized === 'about') {
    return { type: 'about' }
  }

  if (normalized.startsWith(FOLDER_HASH_PREFIX)) {
    const folderPath = normalized.slice(FOLDER_HASH_PREFIX.length)
    const [folderId, folderDetailId, lightboxSegment, imageIndexValue] = folderPath.split('/')
    if (FOLDER_MAP.has(folderId)) {
      const folderImageIndex = lightboxSegment === FOLDER_LIGHTBOX_HASH_SEGMENT ? Number(imageIndexValue) : null
      return {
        type: 'folder',
        folderId,
        folderDetailId: folderDetailId || null,
        folderImageIndex: Number.isInteger(folderImageIndex) && folderImageIndex >= 0 ? folderImageIndex : null,
      }
    }
  }

  if (normalized.startsWith(ROOM_HASH_PREFIX)) {
    const roomNumber = Number(normalized.slice(ROOM_HASH_PREFIX.length))
    if (Number.isInteger(roomNumber) && roomNumber >= 1 && roomNumber <= ROOM_FILES.length) {
      return { type: 'room', roomIndex: roomNumber - 1 }
    }
  }

  if (normalized === 'house') {
    return { type: 'home', showHouse: true }
  }

  return { type: 'home' }
}

function LoadingCursor() {
  const { gl } = useThree()
  useEffect(() => {
    const el = gl.domElement
    el.classList.add('cursor-working')
    return () => el.classList.remove('cursor-working')
  }, [gl])
  return null
}

function LoadingCanvasFallback() {
  return (
    <>
      <LoadingCursor />
      <Html fullscreen zIndexRange={[1000, 1000]} pointerEvents="none">
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: MAC_LIGHT_FONT_STACK,
            fontSize: '12px',
            color: 'rgba(0,0,0,0.56)',
            textTransform: 'lowercase',
            letterSpacing: '0.08em',
            background: 'rgba(255,255,255,0.18)',
          }}
        >
          loading
        </div>
      </Html>
    </>
  )
}

function navigateWithHash(nextHash) {
  if (typeof window === 'undefined') return
  if (window.location.hash === nextHash) return
  window.location.hash = nextHash
}

function getFolderRouteKey(folderId, folderDetailId = null, folderImageIndex = null) {
  if (!folderId) return ABOUT_HOME_TAB.id
  const routeParts = [folderId]
  if (folderDetailId) routeParts.push(folderDetailId)
  if (folderDetailId && folderImageIndex != null) routeParts.push(FOLDER_LIGHTBOX_HASH_SEGMENT, String(folderImageIndex))
  return routeParts.join('/')
}

function getFolderRouteParts(entryId) {
  if (!entryId || entryId === ABOUT_HOME_TAB.id) return { folderId: null, folderDetailId: null, folderImageIndex: null }
  const [folderId, folderDetailId, lightboxSegment, imageIndexValue] = String(entryId).split('/')
  const folderImageIndex = lightboxSegment === FOLDER_LIGHTBOX_HASH_SEGMENT ? Number(imageIndexValue) : null
  return {
    folderId,
    folderDetailId: folderDetailId || null,
    folderImageIndex: Number.isInteger(folderImageIndex) && folderImageIndex >= 0 ? folderImageIndex : null,
  }
}

function getAboutAddress(folderId, tabId = 'about', folderDetailId = null, folderImageIndex = null) {
  if (folderId && FOLDER_MAP.has(folderId)) {
    const pathParts = [folderId]
    if (folderDetailId) pathParts.push(folderDetailId)
    if (folderDetailId && folderImageIndex != null) pathParts.push(FOLDER_LIGHTBOX_HASH_SEGMENT, String(folderImageIndex))
    return `${ABOUT_BASE_URL}${pathParts.join('/')}`
  }

  if (tabId === ABOUT_HOME_TAB.id) {
    return ABOUT_HOME_TAB.address
  }

  const folder = FOLDER_MAP.get(tabId)
  if (folder) {
    return `${ABOUT_BASE_URL}${folder.id}`
  }

  return ABOUT_HOME_TAB.address
}

function getAboutTabId(folderId) {
  if (!folderId) return ABOUT_HOME_TAB.id
  if (FOLDER_MAP.has(folderId)) return folderId
  return ABOUT_HOME_TAB.id
}

function getAboutHistoryEntry(route) {
  if (route?.type === 'folder' && route.folderId && FOLDER_MAP.has(route.folderId)) {
    return getFolderRouteKey(route.folderId, route.folderDetailId, route.folderImageIndex)
  }

  return ABOUT_HOME_TAB.id
}

function getHashForAboutHistoryEntry(entryId) {
  if (entryId && entryId !== ABOUT_HOME_TAB.id) {
    const { folderId } = getFolderRouteParts(entryId)
    if (folderId && FOLDER_MAP.has(folderId)) {
      return `#${FOLDER_HASH_PREFIX}${entryId}`
    }
  }

  return ABOUT_HASH
}

function AboutBrowserChrome({
  tabs,
  activeTabId,
  addressValue,
  onSelectTab,
  onBack,
  onForward,
  onReload,
  canGoBack,
  canGoForward,
  isMobileLayout = false,
}) {
  const navButtons = [
    { id: 'back', label: '<', onClick: onBack, disabled: !canGoBack },
    { id: 'forward', label: '>', onClick: onForward, disabled: !canGoForward },
    { id: 'reload', label: 'R', onClick: onReload, disabled: false },
  ]

  return (
    <div
      style={{
        width: '100%',
        padding: '6px 10px 8px',
        background: 'linear-gradient(180deg, #efefef 0%, #cfcfcf 58%, #bcbcbc 100%)',
        borderBottom: '1px solid #8f8f8f',
        boxSizing: 'border-box',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.85)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          gap: '4px',
          overflowX: isMobileLayout ? 'auto' : 'hidden',
          overflowY: 'hidden',
          paddingBottom: 0,
          scrollbarWidth: 'none',
        }}
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab)}
              style={{
                border: '1px solid #7f7f7f',
                borderBottom: isActive ? '1px solid #e9e9e9' : '1px solid #707070',
                borderTopLeftRadius: '6px',
                borderTopRightRadius: '6px',
                background: isActive
                  ? 'linear-gradient(180deg, #fdfdfd 0%, #ebebeb 100%)'
                  : 'linear-gradient(180deg, #c8c8c8 0%, #a9a9a9 100%)',
                boxShadow: isActive
                  ? 'inset 0 1px 0 rgba(255,255,255,0.95)'
                  : 'inset 0 1px 0 rgba(255,255,255,0.45)',
                color: '#222',
                padding: isMobileLayout ? '12px 10px' : '4px 10px 5px',
                fontFamily: MAC_LIGHT_FONT_STACK,
                fontSize: '11px',
                fontWeight: 400,
                lineHeight: 1,
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div
        style={{
          marginTop: '-1px',
          border: '1px solid #8c8c8c',
          background: 'linear-gradient(180deg, #f8f8f8 0%, #d8d8d8 100%)',
          padding: '5px 8px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'nowrap',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.95)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          {navButtons.map((button) => (
            <button
              key={button.id}
              type="button"
              onClick={button.onClick}
              disabled={button.disabled}
              aria-label={button.id}
              style={{
                width: isMobileLayout ? '36px' : '18px',
                height: isMobileLayout ? '36px' : '18px',
                borderRadius: '50%',
                border: '1px solid #8e8e8e',
                background: 'linear-gradient(180deg, #fbfbfb 0%, #cfcfcf 100%)',
                color: button.disabled ? '#9a9a9a' : '#666',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '10px',
                lineHeight: 1,
                opacity: button.disabled ? 0.55 : 1,
                cursor: button.disabled ? 'default' : 'pointer',
                padding: 0,
              }}
            >
              {button.label}
            </button>
          ))}
        </div>

        <div
          style={{
            flex: 1,
            minWidth: 0,
            border: '1px solid #949494',
            borderRadius: '12px',
            background: '#fff',
            padding: '3px 10px',
            boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.12)',
          }}
        >
          <span
            style={{
              display: 'block',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontFamily: ARIAL_FONT_STACK,
              fontSize: '12px',
              color: '#333',
            }}
          >
            {addressValue}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          <span
            aria-hidden="true"
            style={{
              width: '18px',
              height: '18px',
              borderRadius: '4px',
              border: '1px solid #919191',
              background: 'linear-gradient(180deg, #fafafa 0%, #cecece 100%)',
            }}
          />
          <span
            aria-hidden="true"
            style={{
              width: '18px',
              height: '18px',
              borderRadius: '50%',
              border: '1px solid #919191',
              background: 'linear-gradient(180deg, #fafafa 0%, #cecece 100%)',
            }}
          />
        </div>
      </div>
    </div>
  )
}

function TallyEmbed() {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined

    const scriptSrc = 'https://tally.so/widgets/embed.js'
    const loadEmbeds = () => {
      if (typeof window !== 'undefined' && window.Tally && typeof window.Tally.loadEmbeds === 'function') {
        window.Tally.loadEmbeds()
        return
      }

      document.querySelectorAll('iframe[data-tally-src]:not([src])').forEach((iframe) => {
        iframe.src = iframe.dataset.tallySrc
      })
    }

    const existingScript = document.querySelector(`script[src="${scriptSrc}"]`)
    if (existingScript) {
      loadEmbeds()
      return undefined
    }

    const script = document.createElement('script')
    script.src = scriptSrc
    script.async = true
    script.onload = loadEmbeds
    script.onerror = loadEmbeds
    document.body.appendChild(script)

    return undefined
  }, [])

  return (
    <iframe
      data-tally-src="https://tally.so/embed/LZYxkJ?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1"
      loading="lazy"
      width="100%"
      height="3693"
      frameBorder="0"
      marginHeight="0"
      marginWidth="0"
      title="girl is a spectrum: open archive of 3D messes"
      style={{
        display: 'block',
        width: '100%',
        minHeight: '3693px',
        border: 'none',
        background: 'transparent',
      }}
    />
  )
}

function NodeGraph({ images, onOpenImage }) {
  const containerRef = React.useRef(null)
  const [size, setSize] = React.useState({ w: 800, h: 600 })
  const [transform, setTransform] = React.useState({ x: 0, y: 0, scale: 1 })
  const [nodes, setNodes] = React.useState([])
  const animRef = React.useRef(null)
  const nodesRef = React.useRef([])
  const isPanningRef = React.useRef(false)
  const panStartRef = React.useRef({ x: 0, y: 0, tx: 0, ty: 0 })

  // Measure container
  React.useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setSize({ w: el.offsetWidth, h: el.offsetHeight })
    })
    ro.observe(el)
    setSize({ w: el.offsetWidth, h: el.offsetHeight })
    return () => ro.disconnect()
  }, [])

  // Init nodes in a spiral around center
  React.useEffect(() => {
    if (!images.length || !size.w) return
    const cx = size.w / 2
    const cy = size.h / 2
    const NODE_SIZE = 52
    const initialized = images.map((image, i) => {
      const angle = (i / images.length) * Math.PI * 2 * Math.ceil(images.length / 8)
      const radius = 80 + (i % 8) * 38 + Math.floor(i / 8) * 42
      return {
        id: i,
        image,
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
        size: NODE_SIZE,
      }
    })
    nodesRef.current = initialized
    setNodes([...initialized])
  }, [images, size.w, size.h])

  // Force simulation
  React.useEffect(() => {
    if (!nodesRef.current.length || !size.w) return
    const cx = size.w / 2
    const cy = size.h / 2
    const TARGET_RADIUS = Math.min(size.w, size.h) * 0.38

    const tick = () => {
      const ns = nodesRef.current
      for (let i = 0; i < ns.length; i++) {
        const n = ns[i]
        // Pull toward orbit radius from center
        const dx = n.x - cx
        const dy = n.y - cy
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const diff = dist - TARGET_RADIUS
        n.vx -= (dx / dist) * diff * 0.004
        n.vy -= (dy / dist) * diff * 0.004
        // Repel from other nodes
        for (let j = i + 1; j < ns.length; j++) {
          const m = ns[j]
          const ex = n.x - m.x
          const ey = n.y - m.y
          const d = Math.sqrt(ex * ex + ey * ey) || 1
          const minD = (n.size + m.size) * 0.6
          if (d < minD) {
            const force = (minD - d) / d * 0.15
            n.vx += ex * force
            n.vy += ey * force
            m.vx -= ex * force
            m.vy -= ey * force
          }
        }
        n.vx *= 0.82
        n.vy *= 0.82
        n.x += n.vx
        n.y += n.vy
      }
      setNodes(ns.map(n => ({ ...n })))
      animRef.current = requestAnimationFrame(tick)
    }
    animRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animRef.current)
  }, [nodes.length, size.w, size.h])

  // Pan handlers
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    isPanningRef.current = true
    panStartRef.current = { x: e.clientX, y: e.clientY, tx: transform.x, ty: transform.y }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  const onPointerMove = (e) => {
    if (!isPanningRef.current) return
    setTransform(t => ({ ...t, x: panStartRef.current.tx + e.clientX - panStartRef.current.x, y: panStartRef.current.ty + e.clientY - panStartRef.current.y }))
  }
  const onPointerUp = (e) => {
    isPanningRef.current = false
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    }
  }
  const onWheel = (e) => {
    e.preventDefault()
    const factor = e.deltaY < 0 ? 1.1 : 0.91
    setTransform(t => ({ ...t, scale: Math.min(4, Math.max(0.2, t.scale * factor)) }))
  }

  const cx = size.w / 2
  const cy = size.h / 2

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', overflow: 'hidden', cursor: 'grab', userSelect: 'none', touchAction: 'none', background: '#fff' }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={onPointerUp}
      onWheel={onWheel}
    >
      <svg width={size.w} height={size.h} style={{ display: 'block' }}>
        <g transform={`translate(${transform.x},${transform.y}) scale(${transform.scale})`}>
          {/* Lines from center to each node */}
          {nodes.map(n => (
            <line
              key={`line-${n.id}`}
              x1={cx} y1={cy}
              x2={n.x} y2={n.y}
              stroke="#d0d0d0"
              strokeWidth={0.8 / transform.scale}
            />
          ))}
          {/* Center dot */}
          <circle cx={cx} cy={cy} r={5} fill="#222" />
          {/* Image nodes */}
          {nodes.map(n => (
            <foreignObject
              key={`node-${n.id}`}
              x={n.x - n.size / 2}
              y={n.y - n.size / 2}
              width={n.size}
              height={n.size}
              style={{ overflow: 'visible', cursor: 'pointer' }}
              onClick={(e) => { e.stopPropagation(); onOpenImage(n.id) }}
            >
              <img
                src={n.image.thumbSrc || n.image.src}
                alt=""
                draggable={false}
                style={{
                  width: `${n.size}px`,
                  height: `${n.size}px`,
                  objectFit: 'cover',
                  display: 'block',
                  borderRadius: '2px',
                  boxShadow: '0 1px 6px rgba(0,0,0,0.18)',
                  pointerEvents: 'none',
                }}
              />
            </foreignObject>
          ))}
        </g>
      </svg>
    </div>
  )
}

function ExhibitionLightbox({ image, onNext, onClose }) {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onNext()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, onNext])

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Next exhibition image"
      onClick={onNext}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483647,
        width: '100vw',
        height: '100vh',
        background: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        boxSizing: 'border-box',
      }}
    >
      <button
        type="button"
        aria-label="Close fullscreen image"
        onClick={(event) => {
          event.stopPropagation()
          onClose()
        }}
        style={{
          position: 'fixed',
          top: '14px',
          right: '16px',
          zIndex: 2147483647,
          border: 'none',
          background: 'transparent',
          padding: 0,
          cursor: 'pointer',
        }}
      >
        <img
          src={GO_BACK_GIF}
          alt="Go back"
          draggable={false}
          style={{ width: 'min(42px, 7vw)', height: 'auto', display: 'block', objectFit: 'contain', cursor: 'pointer' }}
        />
      </button>
      <img
        src={image.src}
        alt={image.alt}
        style={{
          display: 'block',
          width: 'auto',
          height: 'auto',
          maxWidth: '100vw',
          maxHeight: '100vh',
          objectFit: 'contain',
        }}
      />
    </div>
  )
}

const DEFAULT_CAMERA_MOVE_SPEED = 0.2
const ROOM_CAMERA_MOVE_SPEED = 0.05
const DEFAULT_CAMERA_ZOOM_SPEED = 1
const ROOM_CAMERA_ZOOM_SPEED = 2.2

function formatCameraVector(vector) {
  return vector.map((value) => Number(value).toFixed(3)).join(', ')
}

function parseCameraVector(value) {
  const parsed = value
    .replace(/[\[\]]/g, '')
    .split(',')
    .map((part) => Number(part.trim()))

  return parsed.length === 3 && parsed.every(Number.isFinite) ? parsed : null
}

function CameraPositionControlsOverlay({ controlsApiRef }) {
  const [positionInput, setPositionInput] = useState('')
  const [targetInput, setTargetInput] = useState('')
  const [message, setMessage] = useState('')
  const isEditingRef = useRef(false)

  const readCamera = useCallback(() => {
    const cameraState = controlsApiRef.current?.read()
    if (!cameraState) return null

    const nextPosition = formatCameraVector(cameraState.position)
    const nextTarget = formatCameraVector(cameraState.target)
    setPositionInput(nextPosition)
    setTargetInput(nextTarget)
    return { position: nextPosition, target: nextTarget }
  }, [controlsApiRef])

  useEffect(() => {
    const syncTimer = window.setInterval(() => {
      if (!isEditingRef.current) readCamera()
    }, 350)

    return () => window.clearInterval(syncTimer)
  }, [readCamera])

  const applyCamera = () => {
    const nextPosition = parseCameraVector(positionInput)
    const nextTarget = parseCameraVector(targetInput)
    if (!nextPosition || !nextTarget) {
      setMessage('Use three comma-separated numbers.')
      return
    }

    if (!controlsApiRef.current?.apply) {
      setMessage('Camera is not ready yet.')
      return
    }
    controlsApiRef.current.apply(nextPosition, nextTarget)
    setMessage('Applied.')
  }

  const copyCamera = async () => {
    const cameraState = readCamera()
    if (!cameraState) {
      setMessage('Camera is not ready yet.')
      return
    }
    const { position, target } = cameraState
    const text = `position: [${position}], target: [${target}]`
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Copied.')
    } catch {
      setMessage(text)
    }
  }

  const fieldStyle = {
    width: '100%',
    boxSizing: 'border-box',
    border: '1px solid #000',
    background: '#fff',
    color: '#000',
    font: '12px Arial, Helvetica, sans-serif',
    padding: '4px',
  }
  const buttonStyle = {
    border: '1px solid #000',
    background: '#fff',
    color: '#000',
    font: '12px Arial, Helvetica, sans-serif',
    padding: '4px 7px',
  }

  return (
    <div
      style={{
        position: 'fixed',
        left: 12,
        top: 42,
        zIndex: 100,
        width: 286,
        padding: 10,
        background: 'rgba(255,255,255,0.9)',
        border: '1px solid #000',
        color: '#000',
        font: '12px Arial, Helvetica, sans-serif',
        lineHeight: 1.35,
      }}
    >
      <div style={{ marginBottom: 6, fontWeight: 700 }}>camera</div>
      <label style={{ display: 'block', marginBottom: 6 }}>
        position
        <input
          value={positionInput}
          onChange={(event) => setPositionInput(event.target.value)}
          onFocus={() => { isEditingRef.current = true }}
          onBlur={() => { isEditingRef.current = false }}
          style={fieldStyle}
        />
      </label>
      <label style={{ display: 'block', marginBottom: 8 }}>
        target
        <input
          value={targetInput}
          onChange={(event) => setTargetInput(event.target.value)}
          onFocus={() => { isEditingRef.current = true }}
          onBlur={() => { isEditingRef.current = false }}
          style={fieldStyle}
        />
      </label>
      <div style={{ display: 'flex', gap: 6, marginBottom: 7 }}>
        <button type="button" onClick={readCamera} style={buttonStyle}>read</button>
        <button type="button" onClick={applyCamera} style={buttonStyle}>apply</button>
        <button type="button" onClick={copyCamera} style={buttonStyle}>copy</button>
      </div>
      <div style={{ minHeight: 16, wordBreak: 'break-word' }}>{message}</div>
    </div>
  )
}

function Controls({
  moveSpeed = DEFAULT_CAMERA_MOVE_SPEED,
  zoomSpeed = DEFAULT_CAMERA_ZOOM_SPEED,
  rotateSpeed = 0.4,
  panSpeed = 0.4,
  enablePan = true,
  enableZoom = true,
  enableRotate = true,
  dampingFactor = 0.05,
  keyboardAxis = 'flat',
  keyboardTargetMode = 'follow',
  minDistance,
  maxDistance,
  positionControlsApiRef = null,
}) {
  const [subscribeKeys, get] = useKeyboardControls()
  const { camera, invalidate } = useThree()
  useEffect(() => subscribeKeys(state => state.forward || state.backward || state.left || state.right, moving => { if (moving) invalidate() }), [subscribeKeys, invalidate])
  const controlsRef = useRef()

  useEffect(() => {
    if (!positionControlsApiRef) return undefined

    positionControlsApiRef.current = {
      read() {
        return {
          position: camera.position.toArray(),
          target: controlsRef.current?.target?.toArray?.() ?? DEFAULT_CAMERA_TARGET,
        }
      },
      apply(position, target) {
        camera.position.set(...position)
        if (controlsRef.current?.target) {
          controlsRef.current.target.set(...target)
          controlsRef.current.update()
        } else {
          camera.lookAt(...target)
        }
      },
    }

    return () => {
      positionControlsApiRef.current = null
    }
  }, [camera, positionControlsApiRef])

  useFrame(() => {
    const { forward, backward, left, right } = get()

    if (!(forward || backward || left || right)) return

    const forwardDir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion)
    if (keyboardAxis !== 'view') {
      forwardDir.y = 0
    }
    forwardDir.normalize()

    const rightDir = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
    if (keyboardAxis !== 'view') {
      rightDir.y = 0
    }
    rightDir.normalize()

    const moveDir = new THREE.Vector3(0, 0, 0)
    if (forward) moveDir.add(forwardDir)
    if (backward) moveDir.sub(forwardDir)
    if (left) moveDir.sub(rightDir)
    if (right) moveDir.add(rightDir)

    if (moveDir.length() === 0) return

    invalidate()
    moveDir.normalize().multiplyScalar(moveSpeed)
    camera.position.add(moveDir)

    if (controlsRef.current && keyboardTargetMode !== 'fixed') {
      controlsRef.current.target.add(moveDir)
      controlsRef.current.update()
    } else if (controlsRef.current) {
      controlsRef.current.update()
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      rotateSpeed={rotateSpeed}
      zoomSpeed={zoomSpeed}
      panSpeed={panSpeed}
      enablePan={enablePan}
      enableZoom={enableZoom}
      enableRotate={enableRotate}
      enableDamping
      dampingFactor={dampingFactor}
      minDistance={minDistance}
      maxDistance={maxDistance}
    />
  )
}

function EditorControls() {
  return (
    <OrbitControls
      makeDefault
      rotateSpeed={0.4}
      zoomSpeed={1}
      panSpeed={0.4}
      enableDamping
      dampingFactor={0.05}
    />
  )
}

function HomeScene({ onModelLoaded, onOpenRoom, onReady, isMobileLayout = false }) {
  const [homeOccluderRoot, setHomeOccluderRoot] = useState(null)
  const prepareHomeScene = useCallback((scene) => {
    applyRoomMaterialOverrides(scene, DEFAULT_ROOM_RENDER_SETTINGS)
  }, [])
  const handleHomeModelLoaded = useCallback((scene) => {
    setHomeOccluderRoot(scene)
    if (onModelLoaded) onModelLoaded(scene)
  }, [onModelLoaded])
  const handleHomeReady = useCallback(() => {
    onReady?.()
  }, [onReady])

  return (
    <KeyboardControls map={keyboardMap}>
      <Canvas
        gl={isMobileLayout ? MOBILE_CANVAS_GL_OPTIONS : CANVAS_GL_OPTIONS}
        dpr={isMobileLayout ? [1, 1.5] : [1, 2]}
        frameloop={isMobileLayout ? 'demand' : 'always'}
        camera={{ position: LANDING_CAMERA_POSITION, fov: isMobileLayout ? 42 : 47.5 }}
        style={{ cursor: 'inherit', touchAction: isMobileLayout ? 'none' : 'auto' }}
      >
        <color attach="background" args={['#fff']} />
        <Suspense fallback={<LoadingCanvasFallback />}>
          <RendererSettings toneMapping={DEFAULT_ROOM_RENDER_SETTINGS.toneMapping} exposure={DEFAULT_ROOM_RENDER_SETTINGS.exposure} />
          <Stage environment={null} intensity={DEFAULT_ROOM_RENDER_SETTINGS.environmentIntensity} shadows={false} adjustCamera={false}>
            <Model url={getHomeAssetUrl(isMobileLayout)} onLoaded={handleHomeModelLoaded} prepareScene={prepareHomeScene}>
              <DoorLinks doors={DOOR_LINKS} onOpenRoom={onOpenRoom} occluderRoot={homeOccluderRoot} isMobileLayout={isMobileLayout} />
            </Model>
          </Stage>
          <Controls
            enablePan={!isMobileLayout}
            zoomSpeed={isMobileLayout ? 0.8 : DEFAULT_CAMERA_ZOOM_SPEED}
            rotateSpeed={isMobileLayout ? 0.32 : 0.4}
            dampingFactor={isMobileLayout ? 0.08 : 0.05}
          />
          {isMobileLayout
            ? <FitCameraToScene scene={homeOccluderRoot} enabled margin={1.1} targetYOffset={-0.04} />
            : <CameraReset position={LANDING_CAMERA_POSITION} />}
          <FirstFrameSignal onReady={handleHomeReady} />
        </Suspense>
      </Canvas>
    </KeyboardControls>
  )
}

function buildCornerPreviewGeometry(corners) {
  if (!Array.isArray(corners) || corners.length !== 4 || corners.some((corner) => !corner)) return null

  const vertices = new Float32Array([
    ...corners[0],
    ...corners[1],
    ...corners[2],
    ...corners[0],
    ...corners[2],
    ...corners[3],
  ])

  const next = new THREE.BufferGeometry()
  next.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
  next.computeVertexNormals()
  return next
}

function buildCornerLoopGeometry(corners) {
  if (!Array.isArray(corners) || corners.some((corner) => !corner)) return null

  const ordered = [...corners, corners[0]].flat()
  const next = new THREE.BufferGeometry()
  next.setAttribute('position', new THREE.Float32BufferAttribute(ordered, 3))
  return next
}

function CornerPreview({ corners, activeCornerIndex }) {
  const meshGeometry = useMemo(() => buildCornerPreviewGeometry(corners), [corners])
  const lineGeometry = useMemo(() => buildCornerLoopGeometry(corners), [corners])

  useEffect(() => () => meshGeometry?.dispose(), [meshGeometry])
  useEffect(() => () => lineGeometry?.dispose(), [lineGeometry])

  return (
    <group>
      {meshGeometry ? (
        <mesh geometry={meshGeometry} renderOrder={900}>
          <meshBasicMaterial
            color="#ff6b6b"
            transparent
            opacity={0.22}
            side={THREE.DoubleSide}
            depthTest={false}
            depthWrite={false}
          />
        </mesh>
      ) : null}

      {lineGeometry ? (
        <line geometry={lineGeometry} renderOrder={901}>
          <lineBasicMaterial color="#ff6b6b" transparent opacity={0.95} depthTest={false} />
        </line>
      ) : null}

      {corners.map((corner, index) => {
        if (!corner) return null

        return (
          <mesh key={`corner-preview-${index}`} position={corner} renderOrder={902}>
            <sphereGeometry args={[activeCornerIndex === index ? 0.009 : 0.007, 24, 24]} />
            <meshBasicMaterial color={activeCornerIndex === index ? '#ffffff' : '#ff6b6b'} depthTest={false} />
          </mesh>
        )
      })}
    </group>
  )
}

function HomeEditorScene({ corners, activeCornerIndex, onPickPoint }) {
  return (
    <Canvas gl={CANVAS_GL_OPTIONS} camera={{ position: LANDING_CAMERA_POSITION, fov: 47.5 }} style={{ cursor: 'crosshair' }}>
      <color attach="background" args={['#fff']} />
      <Suspense fallback={<LoadingCanvasFallback />}>
        <Stage environment="city" intensity={0.5} shadows={false} adjustCamera={false}>
          <group
            onClick={(event) => {
              if (activeCornerIndex == null) return
              event.stopPropagation()
              onPickPoint([event.point.x, event.point.y, event.point.z])
            }}
          >
            <Model url={getHomeAssetUrl()}>
              <CornerPreview corners={corners} activeCornerIndex={activeCornerIndex} />
            </Model>
          </group>
        </Stage>
        <EditorControls />
        <CameraReset position={LANDING_CAMERA_POSITION} />
      </Suspense>
    </Canvas>
  )
}

function CameraReset({ position, target = DEFAULT_CAMERA_TARGET, fov }) {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    camera.position.set(...position)
    if (fov != null && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
    if (controls?.target) {
      controls.target.set(...target)
      controls.update()
    } else {
      camera.lookAt(...target)
    }
    invalidate()
  }, [camera, controls, position, target, fov, invalidate])

  return null
}

function FitCameraToScene({ scene, enabled, basePosition = LANDING_CAMERA_POSITION, margin = 1.16, targetYOffset = 0 }) {
  const camera = useThree((state) => state.camera)
  const controls = useThree((state) => state.controls)
  const { width, height } = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)

  useLayoutEffect(() => {
    if (!enabled || !scene) return

    scene.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(scene)
    if (box.isEmpty()) return

    const center = box.getCenter(new THREE.Vector3())
    const size = box.getSize(new THREE.Vector3())
    const target = center.clone().add(new THREE.Vector3(0, size.y * targetYOffset, 0))
    const direction = new THREE.Vector3(...basePosition)
      .sub(new THREE.Vector3(...DEFAULT_CAMERA_TARGET))
      .normalize()
    const distance = perspectiveFitDistance(box, target, direction, camera.fov, camera.aspect, margin, scene)

    camera.position.copy(target).add(direction.multiplyScalar(distance))
    camera.near = Math.max(distance / 100, 0.001)
    camera.far = Math.max(distance * 100, 100)
    camera.lookAt(target)
    camera.updateProjectionMatrix()

    if (controls?.target) {
      controls.target.copy(target)
      controls.update()
    }
    invalidate()
  }, [basePosition, camera, controls, enabled, margin, scene, targetYOffset, width, height, invalidate])

  return null
}

function FirstFrameSignal({ onReady }) {
  const hasSignaledRef = useRef(false)

  useFrame(() => {
    if (hasSignaledRef.current) return
    hasSignaledRef.current = true
    onReady?.()
  })

  return null
}

function DoorLinkArea({ door, onOpenRoom, occluderMeshes, isHovered = false, onHoverChange, isMobileLayout = false }) {
  const corners = Array.isArray(door.corners) ? door.corners : []
  const meshRef = useRef(null)
  const occlusionRaycaster = useMemo(() => new THREE.Raycaster(), [])

  const geometry = useMemo(() => {
    if (corners.length !== 4) return null

    const center = corners.reduce((sum, corner) => sum.add(new THREE.Vector3(...corner)), new THREE.Vector3()).multiplyScalar(0.25)
    const hitCorners = isMobileLayout
      ? corners.map(corner => new THREE.Vector3(...corner).sub(center).multiplyScalar(1.2).add(center).toArray())
      : corners
    const vertices = new Float32Array([
      ...hitCorners[0],
      ...hitCorners[1],
      ...hitCorners[2],
      ...hitCorners[0],
      ...hitCorners[2],
      ...hitCorners[3],
    ])

    const next = new THREE.BufferGeometry()
    next.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
    next.computeVertexNormals()
    return next
  }, [corners, isMobileLayout])

  useEffect(() => () => geometry?.dispose(), [geometry])

  const isDoorClearlyOccluded = useCallback((raycaster, doorDistance) => {
    if (door.ignoreOcclusion || !occluderMeshes?.length) return false

    const maxVisibleDistance = doorDistance - DOOR_OCCLUSION_CLEARANCE
    if (maxVisibleDistance <= raycaster.near) return false

    occlusionRaycaster.ray.copy(raycaster.ray)
    occlusionRaycaster.near = raycaster.near
    occlusionRaycaster.far = maxVisibleDistance
    occlusionRaycaster.layers.mask = raycaster.layers.mask

    return occlusionRaycaster.intersectObjects(occluderMeshes, false).length > 0
  }, [door.ignoreOcclusion, occluderMeshes, occlusionRaycaster])

  const raycast = useCallback((raycaster, intersects) => {
    if (!meshRef.current) return

    const nextHits = []
    THREE.Mesh.prototype.raycast.call(meshRef.current, raycaster, nextHits)

    nextHits.forEach((hit) => {
      if (!isDoorClearlyOccluded(raycaster, hit.distance)) {
        intersects.push(hit)
      }
    })
  }, [isDoorClearlyOccluded])

  if (!geometry) return null

  const applyDoorCursor = (event, cursorValue) => {
    const target = event?.nativeEvent?.target
    if (target?.style) target.style.cursor = cursorValue
  }

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      renderOrder={1000}
      raycast={raycast}
      userData={{ isDoorHitArea: true }}
      onPointerOver={isMobileLayout ? undefined : (event) => {
        event.stopPropagation()
        onHoverChange?.(door.roomIndex)
        applyDoorCursor(event, door.cursor || MAIN_KEY_CURSOR)
      }}
      onPointerOut={isMobileLayout ? undefined : (event) => {
        onHoverChange?.(null)
        applyDoorCursor(event, '')
      }}
      onPointerDown={(event) => {
        event.stopPropagation()
        if (!isMobileLayout) modelPreloader.intent(getRoomAssetUrl(door.roomIndex))
      }}
      onClick={(event) => {
        event.stopPropagation()
        if (isMobileLayout && event.delta > 8) return
        onOpenRoom(door.roomIndex + 1)
      }}
    >
      <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} depthTest={false} depthWrite={false} />
      <DoorHoverSparkles corners={corners} visible={isHovered} />
    </mesh>
  )
}

function DoorHoverSparkles({ corners, visible }) {
  const [sparkles, setSparkles] = useState([])
  const nextSparkleId = useRef(0)
  const sparkleTimeouts = useRef([])
  const sparkleInterval = useRef(null)
  const sparkleGifIndex = useRef(Math.floor(Math.random() * CURSOR_TRAIL_GIFS.length))
  const planeOffset = useMemo(() => {
    if (corners.length !== 4) return new THREE.Vector3(0, 0, 0)

    const a = new THREE.Vector3(...corners[0])
    const b = new THREE.Vector3(...corners[1])
    const c = new THREE.Vector3(...corners[2])
    const ab = new THREE.Vector3().subVectors(b, a)
    const ac = new THREE.Vector3().subVectors(c, a)
    const normal = new THREE.Vector3().crossVectors(ab, ac)

    if (normal.lengthSq() === 0) return new THREE.Vector3(0, 0, 0)
    return normal.normalize().multiplyScalar(0.003)
  }, [corners])

  const samplePoint = useCallback(() => {
    if (corners.length !== 4) return null

    const topLeft = new THREE.Vector3(...corners[0])
    const topRight = new THREE.Vector3(...corners[1])
    const bottomRight = new THREE.Vector3(...corners[2])
    const bottomLeft = new THREE.Vector3(...corners[3])
    const u = Math.random()
    const v = Math.random()
    const top = topLeft.clone().lerp(topRight, u)
    const bottom = bottomLeft.clone().lerp(bottomRight, u)
    return top.lerp(bottom, v).add(planeOffset)
  }, [corners, planeOffset])

  useEffect(() => {
    if (!visible || corners.length !== 4) {
      if (sparkleInterval.current) {
        window.clearInterval(sparkleInterval.current)
        sparkleInterval.current = null
      }
      setSparkles([])
      return undefined
    }

    const spawnSparkle = () => {
      const position = samplePoint()
      if (!position) return

      const id = nextSparkleId.current++
      const src = CURSOR_TRAIL_GIFS[sparkleGifIndex.current % CURSOR_TRAIL_GIFS.length]
      sparkleGifIndex.current += 1
      const size = 18 + Math.random() * 14
      setSparkles((current) => [...current, { id, position, src, size }])

      const timeoutId = window.setTimeout(() => {
        setSparkles((current) => current.filter((sparkle) => sparkle.id !== id))
      }, CURSOR_TRAIL_LIFETIME_MS)
      sparkleTimeouts.current.push(timeoutId)
    }

    spawnSparkle()
    sparkleInterval.current = window.setInterval(spawnSparkle, 120)

    return () => {
      if (sparkleInterval.current) {
        window.clearInterval(sparkleInterval.current)
        sparkleInterval.current = null
      }
      sparkleTimeouts.current.forEach((timeoutId) => window.clearTimeout(timeoutId))
      sparkleTimeouts.current = []
      setSparkles([])
    }
  }, [corners, samplePoint, visible])

  return sparkles.map((sparkle) => (
    <Html
      key={sparkle.id}
      position={sparkle.position.toArray()}
      transform
      sprite
      distanceFactor={0.22}
      zIndexRange={[1002, 1002]}
      occlude={false}
      pointerEvents="none"
    >
      <img
        src={sparkle.src}
        alt=""
        draggable="false"
        style={{
          width: `${sparkle.size}px`,
          height: `${sparkle.size}px`,
          objectFit: 'contain',
          userSelect: 'none',
          pointerEvents: 'none',
          transform: 'translate(-35%, -70%)',
        }}
      />
    </Html>
  ))
}

function DoorLinks({ doors, onOpenRoom, occluderRoot, isMobileLayout = false }) {
  const [hoveredRoomIndex, setHoveredRoomIndex] = useState(null)
  useEffect(() => {
    if (isMobileLayout || hoveredRoomIndex == null) return undefined
    // A brief dwell avoids restarting downloads when the cursor simply passes a door.
    const timer = window.setTimeout(() => modelPreloader.intent(getRoomAssetUrl(hoveredRoomIndex, isMobileLayout)), 180)
    return () => window.clearTimeout(timer)
  }, [hoveredRoomIndex, isMobileLayout])
  const occluderMeshes = useMemo(() => {
    if (!occluderRoot) return []

    const nextMeshes = []
    occluderRoot.traverse((child) => {
      if (child?.isMesh && !isWithinDoorHitArea(child)) {
        nextMeshes.push(child)
      }
    })
    return nextMeshes
  }, [occluderRoot])

  return (
    <group>
      {doors.map((door) => (
        <DoorLinkArea
          key={door.id}
          door={door}
          isMobileLayout={isMobileLayout}
          onOpenRoom={onOpenRoom}
          occluderMeshes={occluderMeshes}
          isHovered={hoveredRoomIndex === door.roomIndex}
          onHoverChange={setHoveredRoomIndex}
        />
      ))}
    </group>
  )
}

function RoomTickerBar({ onOpenSubmit, embedded = false }) {
  return (
    <button
      type="button"
      className="room-ticker-bar"
      onClick={onOpenSubmit}
      aria-label="Submit room"
      style={embedded ? { position: 'absolute', zIndex: 6 } : undefined}
    >
      <span>clean my room +++++ clean my room +++++ clean my room +++++</span>
    </button>
  )
}

function MobileDesktopNotice() {
  return (
    <main className="mobile-desktop-notice" aria-label="Desktop notice">
      <img src={HOME_WELCOME_GIF} alt="welcome to my page" />
      <p>please open on desktop</p>
    </main>
  )
}

function RoomRenderVariantControls({ selectedVariantId, onSelectVariant }) {
  const selectedVariant = ROOM_RENDER_VARIANT_MAP.get(selectedVariantId) ?? DEFAULT_ROOM_RENDER_VARIANT

  return (
    <div className="room-render-variant-controls" aria-label="Room render variants">
      <div className="room-render-variant-status">movement test: {selectedVariant.label}</div>
      {ROOM_RENDER_VARIANTS.map((variant) => (
        <button
          type="button"
          key={variant.id}
          className={variant.id === selectedVariantId ? 'is-active' : ''}
          onClick={() => onSelectVariant(variant.id)}
        >
          {variant.label}
        </button>
      ))}
    </div>
  )
}

// ─── Hotspot Picker (dev tool — activate with ?hotspotPicker=1) ───────────────

const hotspotPickerBus = { listeners: [], emit(data) { this.listeners.forEach(fn => fn(data)) }, on(fn) { this.listeners.push(fn); return () => { this.listeners = this.listeners.filter(l => l !== fn) } } }

function HotspotPickerScene({ roomNumber }) {
  const { gl, camera, scene } = useThree()
  const raycaster = useMemo(() => new THREE.Raycaster(), [])

  useEffect(() => {
    const canvas = gl.domElement

    const handleClick = (e) => {
      const rect = canvas.getBoundingClientRect()
      const x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      const y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera({ x, y }, camera)
      const hits = raycaster.intersectObjects(scene.children, true)
      // filter out invisible/picker helper meshes
      const realHit = hits.find(h => h.object?.visible && !(h.object?.userData?.isPickerHelper))
      if (realHit) {
        const pt = realHit.point
        const coords = [
          parseFloat(pt.x.toFixed(4)),
          parseFloat(pt.y.toFixed(4)),
          parseFloat(pt.z.toFixed(4)),
        ]
        hotspotPickerBus.emit({ coords, roomNumber })
      }
    }

    canvas.addEventListener('click', handleClick)
    return () => canvas.removeEventListener('click', handleClick)
  }, [gl, camera, scene, raycaster, roomNumber])

  return null
}

function HotspotPickerOverlay({ roomNumber, roomFile }) {
  const [picks, setPicks] = useState([])
  const [flash, setFlash] = useState(false)

  useEffect(() => {
    return hotspotPickerBus.on(({ coords, roomNumber: rn }) => {
      if (rn !== roomNumber) return
      setPicks(prev => [...prev, coords])
      setFlash(true)
      setTimeout(() => setFlash(false), 300)
    })
  }, [roomNumber])

  const copyAll = () => {
    const text = picks.map(c => `position={[${c.join(', ')}]}`).join('\n')
    navigator.clipboard.writeText(text).catch(() => {})
  }

  const clearAll = () => setPicks([])

  const overlayStyle = {
    position: 'absolute',
    top: '16px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 9999,
    background: flash ? 'rgba(255,100,200,0.97)' : 'rgba(20,10,30,0.92)',
    color: '#fff',
    padding: '14px 20px',
    borderRadius: '12px',
    fontFamily: 'monospace',
    fontSize: '13px',
    maxWidth: '420px',
    width: '90vw',
    boxShadow: '0 4px 24px rgba(0,0,0,0.5)',
    transition: 'background 0.15s',
    pointerEvents: 'auto',
    userSelect: 'text',
  }

  return (
    <div style={overlayStyle}>
      <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '14px' }}>
        🎯 hotspot picker — room {roomNumber} ({roomFile.replace(' WEB.glb', '')})
      </div>
      <div style={{ marginBottom: '10px', opacity: 0.75, fontSize: '12px' }}>
        click anywhere on an object to grab its 3D coordinates!
      </div>
      {picks.length === 0 && (
        <div style={{ opacity: 0.5 }}>no clicks yet — click on something in the room ✨</div>
      )}
      {picks.map((c, i) => (
        <div
          key={i}
          style={{ marginBottom: '4px', cursor: 'pointer', padding: '4px 6px', borderRadius: '6px', background: 'rgba(255,255,255,0.08)' }}
          onClick={() => navigator.clipboard.writeText(`[${c.join(', ')}]`).catch(() => {})}
          title="click to copy this one"
        >
          #{i + 1}: [{c.join(', ')}]
        </div>
      ))}
      {picks.length > 0 && (
        <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
          <button
            onClick={copyAll}
            style={{ flex: 1, padding: '6px', borderRadius: '6px', border: 'none', background: '#ff69b4', color: '#fff', cursor: 'pointer', fontFamily: 'monospace', fontSize: '12px' }}
          >
            copy all
          </button>
          <button
            onClick={clearAll}
            style={{ flex: 1, padding: '6px', borderRadius: '6px', border: 'none', background: 'rgba(255,255,255,0.15)', color: '#fff', cursor: 'pointer', fontFamily: 'monospace', fontSize: '12px' }}
          >
            clear
          </button>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────

function RoomPage({ roomNumber, roomFile, cameraDefault, onBack, onHome, onOpenNextRoom, onOpenSubmit, canGoBack, previousRoomIndex, onReady, isMobileLayout = false }) {
  const positionControlsApiRef = useRef(null)
  const gpuCacheRef = useRef(null)
  const handleReady = useCallback(() => {
    const url = getRoomAssetUrl(roomNumber - 1, isMobileLayout)
    gpuCacheRef.current?.ready(url, modelPreloader.getCached(url))
    onReady?.()
  }, [roomNumber, onReady, isMobileLayout])
  const roomRenderVariantState = useMemo(readRoomRenderVariantFromUrl, [])
  const [roomRenderVariantId, setRoomRenderVariantId] = useState(roomRenderVariantState.variant.id)
  const roomRenderVariant = ROOM_RENDER_VARIANT_MAP.get(roomRenderVariantId) ?? DEFAULT_ROOM_RENDER_VARIANT
  const roomRenderSettings = roomRenderVariant.settings
  const prepareRoomScene = useCallback((scene) => {
    applyRoomMaterialOverrides(scene, roomRenderSettings)
  }, [roomRenderSettings])
  const handleSelectRoomRenderVariant = useCallback((variantId) => {
    setRoomRenderVariantId(variantId)
    writeRoomRenderVariantToUrl(variantId)
  }, [])
  const showPositionControls = useMemo(() => {
    if (typeof window === 'undefined') return false
    const params = new URLSearchParams(window.location.search)
    return (
      params.get('positionControls') === '1' ||
      params.get('cameraControls') === '1' ||
      params.get('controls') === 'position'
    )
  }, [])

  const showHotspotPicker = useMemo(() => {
    if (typeof window === 'undefined') return false
    const params = new URLSearchParams(window.location.search)
    return params.get('hotspotPicker') === '1'
  }, [])

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#fff',
        color: '#000',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}
    >
      <RoomTickerBar onOpenSubmit={onOpenSubmit} />
      <HiddenObjectGame roomNumber={roomNumber} isMobileLayout={isMobileLayout}>
        {({ sceneProps, cameraLocked }) => (
          <KeyboardControls map={keyboardMap}>
            <Canvas
              gl={isMobileLayout ? MOBILE_CANVAS_GL_OPTIONS : CANVAS_GL_OPTIONS}
              dpr={isMobileLayout ? [1, 1.5] : [1, 2]}
              frameloop={isMobileLayout ? 'demand' : 'always'}
              camera={{ position: cameraDefault.position, fov: isMobileLayout ? 54 : 47.5 }}
              style={{ cursor: 'inherit', touchAction: isMobileLayout ? 'none' : 'auto', width: '100%', height: '100%' }}
            >
              <color attach="background" args={['#fff']} />
              <GpuRoomPreparation roomIndex={roomNumber - 1} prepareScene={prepareRoomScene} cacheRef={gpuCacheRef} isMobileLayout={isMobileLayout} />
              <Suspense key={`${roomNumber}-${isMobileLayout}`} fallback={<LoadingCanvasFallback />}>
                <RendererSettings toneMapping={roomRenderSettings.toneMapping} exposure={roomRenderSettings.exposure} />
                {roomRenderVariant.ambientLightIntensity > 0 && <ambientLight intensity={roomRenderVariant.ambientLightIntensity} />}
                <Stage environment={roomRenderVariant.stageEnvironment} intensity={roomRenderSettings.environmentIntensity} shadows={false} adjustCamera={false}>
                  <Model url={getRoomAssetUrl(roomNumber - 1, isMobileLayout)} prepareScene={prepareRoomScene} />
                </Stage>
                <Controls
                  moveSpeed={roomRenderVariant.controls.moveSpeed ?? ROOM_CAMERA_MOVE_SPEED}
                  zoomSpeed={isMobileLayout ? 0.8 : (roomRenderVariant.controls.zoomSpeed ?? ROOM_CAMERA_ZOOM_SPEED)}
                  rotateSpeed={isMobileLayout ? 0.34 : (roomRenderVariant.controls.rotateSpeed ?? 0.4)}
                  panSpeed={roomRenderVariant.controls.panSpeed ?? 0.4}
                  enablePan={cameraLocked ? false : (isMobileLayout ? false : (roomRenderVariant.controls.enablePan ?? true))}
                  enableZoom={cameraLocked ? false : (roomRenderVariant.controls.enableZoom ?? true)}
                  enableRotate={cameraLocked ? false : (roomRenderVariant.controls.enableRotate ?? true)}
                  dampingFactor={roomRenderVariant.controls.dampingFactor ?? 0.05}
                  keyboardAxis={roomRenderVariant.controls.keyboardAxis ?? 'flat'}
                  keyboardTargetMode={roomRenderVariant.controls.keyboardTargetMode ?? 'follow'}
                  minDistance={roomRenderVariant.controls.minDistance}
                  maxDistance={roomRenderVariant.controls.maxDistance}
                  positionControlsApiRef={showPositionControls ? positionControlsApiRef : null}
                />
                <CameraReset position={cameraDefault.position} target={cameraDefault.target} fov={isMobileLayout ? 54 : 47.5} />
                <FirstFrameSignal onReady={handleReady} />
                {showHotspotPicker && <HotspotPickerScene roomNumber={roomNumber} />}
                <HiddenObjectScene roomNumber={roomNumber} {...sceneProps} />
              </Suspense>
            </Canvas>
          </KeyboardControls>
        )}
      </HiddenObjectGame>
      {showPositionControls && <CameraPositionControlsOverlay controlsApiRef={positionControlsApiRef} />}
      {showHotspotPicker && <HotspotPickerOverlay roomNumber={roomNumber} roomFile={roomFile} />}
      {roomRenderVariantState.enabled && (
        <RoomRenderVariantControls
          selectedVariantId={roomRenderVariant.id}
          onSelectVariant={handleSelectRoomRenderVariant}
        />
      )}

      <button
        type="button"
        onClick={onBack}
        onPointerEnter={() => modelPreloader.intent(isMobileLayout ? null : getRoomAssetUrl(previousRoomIndex))}
        onFocus={() => modelPreloader.intent(isMobileLayout ? null : getRoomAssetUrl(previousRoomIndex))}
        disabled={!canGoBack}
        style={{
          position: 'absolute',
          bottom: isMobileLayout ? 'max(18px, env(safe-area-inset-bottom))' : '48px',
          left: isMobileLayout ? '16px' : '24px',
          border: 'none',
          background: 'transparent',
          padding: 0,
          zIndex: 20,
          cursor: canGoBack ? 'pointer' : 'default',
        }}
        aria-label="Go back to previous room"
      >
        <img
          src={GO_BACK_GIF}
          alt="Go back"
          style={{ width: isMobileLayout ? '48px' : 'min(55px, 9vw)', height: 'auto', display: 'block', objectFit: 'contain', cursor: canGoBack ? 'pointer' : 'default' }}
        />
      </button>

      <button
        type="button"
        onClick={onHome}
        onPointerEnter={() => modelPreloader.intent(isMobileLayout ? null : getHomeAssetUrl())}
        onFocus={() => modelPreloader.intent(isMobileLayout ? null : getHomeAssetUrl())}
        aria-label="Go home"
        style={{
          position: 'absolute',
          top: isMobileLayout ? 'calc(44px + env(safe-area-inset-top))' : '24px',
          right: isMobileLayout ? '16px' : '24px',
          zIndex: 60,
          border: 'none',
          background: 'transparent',
          padding: 0,
          cursor: 'pointer',
        }}
      >
        <img
          src={ABOUT_HOME_GIF}
          alt="home"
          draggable={false}
          style={{ width: isMobileLayout ? '48px' : 'min(55px, 9vw)', height: 'auto', display: 'block', objectFit: 'contain', cursor: 'pointer' }}
        />
      </button>

      <button
        type="button"
        onClick={onOpenNextRoom}
        onPointerEnter={() => modelPreloader.intent(isMobileLayout ? null : getRoomAssetUrl(roomNumber % ROOM_FILES.length))}
        onFocus={() => modelPreloader.intent(isMobileLayout ? null : getRoomAssetUrl(roomNumber % ROOM_FILES.length))}
        onPointerDown={() => modelPreloader.intent(isMobileLayout ? null : getRoomAssetUrl(roomNumber % ROOM_FILES.length))}
        aria-label={`Go to room ${roomNumber === ROOM_FILES.length ? 1 : roomNumber + 1}`}
        style={{
          position: 'absolute',
          bottom: isMobileLayout ? 'max(18px, env(safe-area-inset-bottom))' : '48px',
          right: isMobileLayout ? '16px' : '24px',
          zIndex: 60,
          border: 'none',
          background: 'transparent',
          padding: 0,
          cursor: 'pointer',
        }}
      >
        <img
          src={NEXT_DOOR_GIF}
          alt={`Go to room ${roomNumber === ROOM_FILES.length ? 1 : roomNumber + 1}`}
          style={{ width: isMobileLayout ? '48px' : 'min(55px, 9vw)', height: 'auto', display: 'block', objectFit: 'contain', cursor: 'pointer' }}
        />
      </button>
    </div>
  )
}

function SceneTransitionCover({ snapshot }) {
  const host = useRef(null)
  useLayoutEffect(() => {
    if (!snapshot || !host.current) return undefined
    snapshot.style.cssText = 'width:100%;height:100%;display:block;object-fit:cover;user-select:none'
    host.current.appendChild(snapshot)
    return () => snapshot.remove()
  }, [snapshot])
  if (!snapshot) return null

  return (
    <div
      ref={host}
      data-scene-transition="cover"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        pointerEvents: 'none',
        overflow: 'hidden',
        backgroundColor: '#fff',
      }}
    >
    </div>
  )
}

function TinyPlayer({ onTitleBarMouseDown, width = 290, isMobileLayout = false }) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const audioRef = useRef(null)
  const scale = width / 290

  const song = SONGS[currentIndex]

  const fmt = (s) => {
    if (!isFinite(s) || s < 0) return '0:00'
    const m = Math.floor(s / 60)
    const sec = Math.floor(s % 60)
    return `${m}:${sec.toString().padStart(2, '0')}`
  }

  const fmtNeg = (cur, dur) => {
    if (!isFinite(dur) || dur <= 0) return '-0:00'
    const remaining = Math.max(dur - cur, 0)
    const m = Math.floor(remaining / 60)
    const sec = Math.floor(remaining % 60)
    return `-${m}:${sec.toString().padStart(2, '0')}`
  }

  const togglePlay = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) {
      audio.pause()
      setIsPlaying(false)
    } else {
      audio.play().catch(() => {})
      setIsPlaying(true)
    }
  }, [isPlaying])

  const prevSong = useCallback(() => {
    const audio = audioRef.current
    if (audio) { audio.pause(); audio.currentTime = 0 }
    setIsPlaying(false)
    setCurrentTime(0)
    setCurrentIndex((i) => (i - 1 + SONGS.length) % SONGS.length)
  }, [])

  const nextSong = useCallback(() => {
    const audio = audioRef.current
    if (audio) { audio.pause(); audio.currentTime = 0 }
    setIsPlaying(false)
    setCurrentTime(0)
    setCurrentIndex((i) => (i + 1) % SONGS.length)
  }, [])

  const handleSeek = useCallback((e) => {
    const audio = audioRef.current
    if (!audio || !isFinite(duration) || duration <= 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    audio.currentTime = ratio * duration
    setCurrentTime(audio.currentTime)
  }, [duration])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.src = SONGS[currentIndex].src
    audio.currentTime = 0
    setCurrentTime(0)
    setDuration(0)
    if (isPlaying) {
      audio.play().catch(() => {})
    }
  }, [currentIndex]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onTime = () => setCurrentTime(audio.currentTime)
    const onDuration = () => setDuration(audio.duration)
    const onEnded = () => {
      setIsPlaying(false)
      setCurrentIndex((i) => (i + 1) % SONGS.length)
    }
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('durationchange', onDuration)
    audio.addEventListener('loadedmetadata', onDuration)
    audio.addEventListener('ended', onEnded)
    return () => {
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('durationchange', onDuration)
      audio.removeEventListener('loadedmetadata', onDuration)
      audio.removeEventListener('ended', onEnded)
    }
  }, [])


  const pct = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div style={{ width: `${width}px`, userSelect: 'none', borderRadius: `${8 * scale}px`, overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.18)', fontFamily: MAC_LIGHT_FONT_STACK }}>
      {/* Title bar */}
      <div onMouseDown={onTitleBarMouseDown} className={onTitleBarMouseDown ? 'cursor-grab' : ''} style={{ background: 'linear-gradient(180deg,#e8e8e8 0%,#d0d0d0 100%)', padding: `${5 * scale}px ${8 * scale}px`, display: 'flex', alignItems: 'center', gap: `${6 * scale}px`, borderBottom: '1px solid #b0b0b0', userSelect: 'none' }}>
        <span style={{ width: `${10 * scale}px`, height: `${10 * scale}px`, borderRadius: '50%', background: '#ff5f57', border: '0.5px solid #e0443e', display: 'inline-block' }} />
        <span style={{ width: `${10 * scale}px`, height: `${10 * scale}px`, borderRadius: '50%', background: '#febc2e', border: '0.5px solid #d4a017', display: 'inline-block' }} />
        <span style={{ width: `${10 * scale}px`, height: `${10 * scale}px`, borderRadius: '50%', background: '#28c840', border: '0.5px solid #1aab29', display: 'inline-block' }} />
        <span style={{ flex: 1, textAlign: 'center', fontSize: isMobileLayout ? '11px' : `${11 * scale}px`, fontWeight: 500, color: '#333', marginRight: `${30 * scale}px` }}>Tiny Player</span>
      </div>

      {/* Body */}
      <div style={{ background: '#f5f5f5', padding: isMobileLayout ? '8px 4px 6px' : `${8 * scale}px ${10 * scale}px ${6 * scale}px` }}>
        <div style={{ fontWeight: 700, fontSize: isMobileLayout ? '12px' : `${12 * scale}px`, color: '#1a1a1a', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', textAlign: 'center' }}>{song.title}</div>
        <div style={{ fontWeight: 300, fontSize: isMobileLayout ? '11px' : `${11 * scale}px`, color: '#666', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', textAlign: 'center', marginTop: `${1 * scale}px` }}>{song.artist}</div>

        {/* Transport buttons */}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: isMobileLayout ? 0 : `${18 * scale}px`, margin: `${9 * scale}px 0 ${8 * scale}px` }}>
          <button type="button" aria-label="Previous" onClick={prevSong} style={{ width: isMobileLayout ? '44px' : `${32 * scale}px`, height: isMobileLayout ? '44px' : `${32 * scale}px`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', padding: 0, fontSize: isMobileLayout ? '18px' : `${16 * scale}px`, color: '#333', lineHeight: 1, cursor: 'inherit' }}>⏮</button>
          <button type="button" aria-label={isPlaying ? 'Pause' : 'Play'} onClick={togglePlay} style={{ width: isMobileLayout ? '44px' : `${36 * scale}px`, height: isMobileLayout ? '44px' : `${36 * scale}px`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', padding: 0, fontSize: isMobileLayout ? '18px' : `${18 * scale}px`, color: '#333', lineHeight: 1, cursor: 'inherit' }}>{isPlaying ? '⏸' : '▶'}</button>
          <button type="button" aria-label="Next" onClick={nextSong} style={{ width: isMobileLayout ? '44px' : `${32 * scale}px`, height: isMobileLayout ? '44px' : `${32 * scale}px`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', padding: 0, fontSize: isMobileLayout ? '18px' : `${16 * scale}px`, color: '#333', lineHeight: 1, cursor: 'inherit' }}>⏭</button>
        </div>

        {/* Seek bar */}
        {isMobileLayout ? (
          <input type="range" aria-label="Seek in song" min="0" max="100" step="0.1" value={pct} disabled={!Number.isFinite(duration) || duration <= 0}
            onChange={event => { const next = Number(event.target.value) / 100 * duration; if (audioRef.current && Number.isFinite(next)) { audioRef.current.currentTime = next; setCurrentTime(next) } }}
            style={{ width: '100%', margin: 0, height: 32, accentColor: '#4a90d9' }} />
        ) : <div
          onClick={handleSeek}
          style={{ position: 'relative', height: `${6 * scale}px`, background: '#ccc', borderRadius: `${3 * scale}px`, margin: `0 ${2 * scale}px ${4 * scale}px`, cursor: 'inherit' }}
        >
          <div style={{ position: 'absolute', left: 0, top: 0, height: '100%', width: `${pct}%`, background: '#4a90d9', borderRadius: '3px' }} />
          <div style={{ position: 'absolute', top: '50%', left: `${pct}%`, transform: 'translate(-50%,-50%)', width: `${10 * scale}px`, height: `${10 * scale}px`, borderRadius: '50%', background: '#fff', border: `${1.5 * scale}px solid #4a90d9`, pointerEvents: 'none' }} />
        </div>

        }
        {/* Time display */}
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: isMobileLayout ? '11px' : `${10 * scale}px`, color: '#888', padding: `0 ${2 * scale}px` }}>
          <span>{fmt(currentTime)}</span>
          <span>{fmtNeg(currentTime, duration)}</span>
        </div>
      </div>

      {/* Footer */}
      <div style={{ background: '#e0e0e0', borderTop: '1px solid #c0c0c0', padding: `${3 * scale}px ${10 * scale}px`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: isMobileLayout ? '11px' : `${10 * scale}px`, color: '#888' }}>
        <span>320kbps</span>
        <span>{currentIndex + 1} / {SONGS.length}</span>
      </div>

      <audio ref={audioRef} preload={isPlaying ? 'auto' : 'metadata'} />
    </div>
  )
}

function DiaryDeck({ left, top, width, availableHeight, inline = false, compact = false, onOpenDiary, measureRef, isMobileLayout = false }) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [lastShown, setLastShown] = useState(0)
  const [settled, setSettled] = useState(() => new Set())
  const [intent, setIntent] = useState(null)
  // Keep the last front card visible if the network is slower than the 5.2s timer.
  const selected = DIARY_PHOTOS[currentIndex]
  const shownIndex = settled.has(selected) ? currentIndex : lastShown
  useLayoutEffect(() => setLastShown(shownIndex), [shownIndex])
  const photoCount = DIARY_PHOTOS.length
  const autoplayTimerRef = useRef(null)
  const deckHeight = isMobileLayout ? availableHeight : compact ? availableHeight : inline ? Math.max(280, Math.min(availableHeight ?? 360, 360)) : Math.max(90, Math.min(availableHeight, 220))
  const cardWidth = isMobileLayout ? Math.max(88, Math.min(width - 46, 126)) : compact ? Math.max(48, width - 12) : inline ? Math.max(164, Math.min(width - 36, 240)) : Math.max(64, Math.min(width - 24, 142))
  const cardHeight = Math.min(deckHeight - 30, cardWidth * 1.52)
  const scale = inline ? cardWidth / 198 : cardWidth / 142
  const titleSize = Math.max(11, 14 * scale)
  const captionSize = Math.max(8.5, 11 * scale)

  const scheduleAutoplay = useCallback(() => {
    if (autoplayTimerRef.current) {
      window.clearTimeout(autoplayTimerRef.current)
    }

    if (photoCount <= 1) return

    autoplayTimerRef.current = window.setTimeout(() => {
      setCurrentIndex((prev) => (prev + 1) % photoCount)
    }, 5200)
  }, [photoCount])

  useEffect(() => {
    // Don't skip a pending card or cancel its request on very slow links.
    if (shownIndex === currentIndex) scheduleAutoplay()

    return () => {
      if (autoplayTimerRef.current) {
        window.clearTimeout(autoplayTimerRef.current)
      }
    }
  }, [currentIndex, shownIndex, scheduleAutoplay])

  const showPrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + photoCount) % photoCount)
    scheduleAutoplay()
  }, [photoCount, scheduleAutoplay])

  const showNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % photoCount)
    scheduleAutoplay()
  }, [photoCount, scheduleAutoplay])

  if (!photoCount) return null

  // All five cards are in the viewport, so loading="lazy" still starts all five originals.
  // Load one at a time, starting with the front and its autoplay successor. A user
  // reaching for an arrow or a card edge can start that neighbour immediately.
  const photoAt = (offset) => DIARY_PHOTOS[(shownIndex + offset + photoCount * 2) % photoCount]
  const visibleCards = [-2, 2, -1, 1, 0].map((offset) => ({ photo: photoAt(offset), offset }))
  const pending = [photoAt(0), selected, photoAt(1), photoAt(-1), photoAt(2), photoAt(-2)].find((photo) => !settled.has(photo))
  const finish = (photo) => setSettled((previous) => previous.has(photo) ? previous : new Set(previous).add(photo))
  const loadProps = (photo) => ({
    fetchpriority: photo === selected || photo === intent || photo === photoAt(0) ? 'high' : 'low',
    src: photo.src,
    onLoad: () => finish(photo),
    onError: () => finish(photo),
  })
  const prepare = (direction) => {
    const request = () => setIntent(photoAt(direction))
    return { onPointerEnter: request, onFocus: request, onPointerDown: request }
  }

  return (
    <div
      ref={measureRef}
      style={{
        position: inline ? 'relative' : 'fixed',
        left,
        top,
        zIndex: 21,
        width,
        height: deckHeight,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        pointerEvents: inline ? 'auto' : 'none',
        margin: inline ? '0 auto' : 0,
      }}
    >
      <div
        style={{
          fontFamily: MAC_LIGHT_FONT_STACK,
          fontSize: `${titleSize}px`,
          fontWeight: 300,
          lineHeight: 1,
          color: '#5871a4',
          letterSpacing: '-0.04em',
          textTransform: 'lowercase',
          marginBottom: `${4 * scale}px`,
          textAlign: 'center',
        }}
      >
        diary
      </div>

      <div
        style={{
          position: 'relative',
          width: '100%',
          height: `${cardHeight}px`,
          pointerEvents: 'auto',
        }}
      >
        {/* Fast repeated clicks can take the selection beyond the edges of the fan. */}
        {pending && !visibleCards.some(({ photo }) => photo === pending) && <img hidden alt="" {...loadProps(pending)} />}
        {visibleCards.map(({ photo, offset }) => {
          const isActive = offset === 0
          const translateX = offset * (cardWidth * 0.105)
          const rotate = offset * 3.2
          const scaleValue = isActive ? 1 : Math.max(0.9, 0.97 - Math.abs(offset) * 0.028)
          const opacity = isActive ? 1 : Math.max(0.5, 0.7 - Math.abs(offset) * 0.07)

          return (
            <button
              key={photoCount >= 5 ? photo.alt : offset}
              type="button"
              {...(isActive ? {} : prepare(Math.sign(offset)))}
              onClick={offset < 0 ? showPrev : offset > 0 ? showNext : onOpenDiary}
              aria-label={offset < 0 ? 'Show previous diary photo' : offset > 0 ? 'Show next diary photo' : 'Open diary'}
              style={{
                position: 'absolute',
                top: 0,
                left: '50%',
                margin: '0 auto',
                width: `${cardWidth}px`,
                height: `${cardHeight}px`,
                padding: 0,
                border: 'none',
                background: 'transparent',
                transform: `translateX(calc(-50% + ${translateX}px)) rotate(${rotate}deg) scale(${scaleValue})`,
                transformOrigin: 'center bottom',
                opacity,
                zIndex: 10 - Math.abs(offset),
                pointerEvents: 'auto',
                cursor: 'pointer',
              }}
            >
              {(settled.has(photo) || photo === pending || photo === intent) && <img
                {...loadProps(photo)}
                alt={photo.alt}
                decoding="async"
                draggable="false"
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'block',
                  objectFit: 'cover',
                  borderRadius: `${18 * scale}px`,
                  boxShadow: isActive
                    ? '0 14px 28px rgba(0,0,0,0.12)'
                    : '0 9px 18px rgba(0,0,0,0.09)',
                  userSelect: 'none',
                }}
              />}
            </button>
          )
        })}

        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: `${6 * scale}px`,
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: `${5 * scale}px`,
            zIndex: isMobileLayout ? 20 : undefined,
          }}
        >
          <button
            type="button"
            {...prepare(-1)}
            onClick={showPrev}
            aria-label="Show previous diary photo"
            style={{
              width: isMobileLayout ? '32px' : `${18 * scale}px`,
              height: isMobileLayout ? '32px' : `${18 * scale}px`,
              borderRadius: '999px',
              border: '1px solid rgba(129,129,129,0.24)',
              background: 'rgba(255,255,255,0.82)',
              color: '#7a7a7a',
              fontSize: isMobileLayout ? '13px' : `${9 * scale}px`,
              lineHeight: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 3px 9px rgba(0,0,0,0.05)',
            }}
          >
            ‹
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: `${4 * scale}px` }}>
            {DIARY_PHOTOS.slice(0, Math.min(photoCount, 5)).map((_, index) => {
              const active = index === currentIndex % Math.min(photoCount, 5)
              return (
                <span
                  key={`diary-dot-${index}`}
                  aria-hidden="true"
                  style={{
                    width: `${active ? 8 * scale : 3.5 * scale}px`,
                    height: `${3.5 * scale}px`,
                    borderRadius: '999px',
                    background: active ? 'rgba(88,113,164,0.82)' : 'rgba(88,113,164,0.24)',
                    transition: 'all 180ms ease',
                  }}
                />
              )
            })}
          </div>

          <button
            type="button"
            {...prepare(1)}
            onClick={showNext}
            aria-label="Show next diary photo"
            style={{
              width: isMobileLayout ? '32px' : `${18 * scale}px`,
              height: isMobileLayout ? '32px' : `${18 * scale}px`,
              borderRadius: '999px',
              border: '1px solid rgba(129,129,129,0.24)',
              background: 'rgba(255,255,255,0.82)',
              color: '#7a7a7a',
              fontSize: isMobileLayout ? '13px' : `${9 * scale}px`,
              lineHeight: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 3px 9px rgba(0,0,0,0.05)',
            }}
          >
            ›
          </button>
        </div>
      </div>


    </div>
  )
}

function AboutPage({
  onBackHome,
  onShowAbout,
  onOpenFolder,
  onBrowserBack,
  onBrowserForward,
  onBrowserReload,
  canBrowserGoBack = false,
  canBrowserGoForward = false,
  activeFolderId = null,
  activeFolderDetailId = null,
  activeFolderImageIndex = null,
  openedFolderIds = [],
  onRememberFolderOpen,
  isTouch = false,
  viewportOverride = null,
}) {
  const editorContentRef = useRef(null)
  const [aboutEditMode] = useState(isAboutEditMode)
  const [aboutLayout, setAboutLayout] = useAboutLayout(aboutEditMode)
  const [editorScrollbar, setEditorScrollbar] = useState({ top: 0, height: 100, enabled: false })
  const rightStageRef = useRef(null)
  const draggedFolderRef = useRef(null)
  const [windowSize, setWindowSize] = useState(() => ({
    width: viewportOverride?.width ?? (typeof window !== 'undefined' ? window.innerWidth : 1440),
    height: viewportOverride?.height ?? (typeof window !== 'undefined' ? unzoomedViewportHeight() : 900),
  }))
  // viewport = the size the page is laid out at; on a small or zoomed desktop window that is the minimum stage, scaled down.
  const stageScale = shouldUseMobileLayout({ viewportWidth: windowSize.width, isTouch })
    ? 1
    : Math.min(1, windowSize.width / DESKTOP_STAGE_MIN_WIDTH, windowSize.height / DESKTOP_STAGE_MIN_HEIGHT)
  const viewport = useMemo(() => ({ width: windowSize.width / stageScale, height: windowSize.height / stageScale }), [windowSize.width, windowSize.height, stageScale])
  const desktopStage = useMemo(() => ({ scale: stageScale, width: viewport.width, height: viewport.height }), [stageScale, viewport])
  const [activeBrowserTab, setActiveBrowserTab] = useState(getAboutTabId(activeFolderId))
  const [browserAddress, setBrowserAddress] = useState(() => getAboutAddress(activeFolderId, getAboutTabId(activeFolderId), activeFolderDetailId, activeFolderImageIndex))
  const [isMobileAboutWindowOpen, setIsMobileAboutWindowOpen] = useState(true)
  const [layoutTuner] = useState(isLayoutTunerEnabled)
  const [mobileLayoutState, setMobileLayoutState] = useState(loadMobileLayout)
  const [desktopLayoutState, setDesktopLayoutState] = useState(loadDesktopLayout)
  const isMobileLayoutEarly = shouldUseMobileLayout({ viewportWidth: windowSize.width, isTouch })
  const mobileLayout = isMobileLayoutEarly ? mobileLayoutState : desktopLayoutState
  const setMobileLayout = isMobileLayoutEarly ? setMobileLayoutState : setDesktopLayoutState
  useEffect(() => {
    if (!layoutTuner || !mobileLayout) return undefined
    const key = isMobileLayoutEarly ? MOBILE_LAYOUT_KEY : DESKTOP_LAYOUT_KEY
    const t = setTimeout(() => { try { localStorage.setItem(key, JSON.stringify(mobileLayout)) } catch { /* ignore */ } }, 300)
    return () => clearTimeout(t)
  }, [layoutTuner, mobileLayout, isMobileLayoutEarly])
  const tuneBlock = useCallback((id, v) => setMobileLayout((prev) => ({ ...(prev ?? {}), [id]: v })), [setMobileLayout])
  const [measuredHeights, setMeasuredHeights] = useState({ about: 0, player: 0, diary: 0 })
  const aboutMeasureRef = useRef(null)
  const playerMeasureRef = useRef(null)
  const diaryMeasureRef = useRef(null)
  const measureFrozen = layoutTuner || Boolean(mobileLayout)
  useLayoutEffect(() => {
    if (measureFrozen) return undefined
    let frame = 0
    const read = () => {
      const about = aboutMeasureRef.current?.offsetHeight ?? 0
      const player = playerMeasureRef.current?.offsetHeight ?? 0
      // diary: measure the visual bounds (rotated cards stick out of the box)
      let diary = 0
      const deck = diaryMeasureRef.current
      if (deck) {
        const r = deck.getBoundingClientRect()
        let maxBottom = r.bottom
        deck.querySelectorAll('img').forEach((img) => { const b = img.getBoundingClientRect().bottom; if (b > maxBottom) maxBottom = b })
        diary = Math.round(maxBottom - r.top)
      }
      setMeasuredHeights((prev) => (Math.abs(prev.about - about) < 2 && Math.abs(prev.player - player) < 2 && Math.abs(prev.diary - diary) < 2 ? prev : { about, player, diary }))
    }
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(read) }
    schedule()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    if (ro) { [aboutMeasureRef, playerMeasureRef, diaryMeasureRef].forEach((ref) => { if (ref.current) ro.observe(ref.current) }) }
    return () => { cancelAnimationFrame(frame); ro?.disconnect() }
  }, [measureFrozen, activeFolderId, viewport.width, viewport.height])
  const [isAboutExpanded, setIsAboutExpanded] = useState(false)
  const isMobileLayout = shouldUseMobileLayout({ viewportWidth: windowSize.width, isTouch })
  // Phone: the layout lives in Nana's 390×669 iPhone frame (see MOBILE_DESIGN_WIDTH), scaled by the phone's width
  // below the fixed browser bar, so it never follows Safari's toolbar and keeps its proportions on every phone.
  const mobileK = isMobileLayout ? viewport.width / MOBILE_DESIGN_WIDTH : 1
  const mobileRefH = MOBILE_DESIGN_HEIGHT * mobileK
  const mobileRefTop = MOBILE_BROWSER_CHROME_HEIGHT * (1 - mobileK)
  // Blocks are part of the page, never pinned to the screen: with pinch-zoom (trackpad) pinned blocks stay put
  // while the folders zoom, and everything slides into one corner. The desktop page doesn't scroll, so this is the same spot.
  const tbProps = { layout: mobileLayout, tuner: layoutTuner, onChange: tuneBlock, mobile: true, position: 'absolute', ...(isMobileLayout ? { refW: viewport.width, refH: mobileRefH, refTop: mobileRefTop, frameScale: mobileK } : { refW: viewport.width, refH: viewport.height, pointerScale: stageScale, cssZoom: true }) }

  // Keep the collage, with a wider reading column and a narrow lane of actual folders.
  // On phones blocks are sized for the design frame and scaled by mobileK.
  const sizeWidth = isMobileLayout ? MOBILE_DESIGN_WIDTH : viewport.width
  const leftColumnX = isMobileLayout ? 12 : 24
  const mobileFolderWidth = Math.min(88, Math.max(76, Math.round(sizeWidth * 0.22)))
  const leftColumnWidth = isMobileLayout
    ? Math.min(340, Math.round(sizeWidth * 0.64), sizeWidth - mobileFolderWidth - 40)
    : Math.max(188, Math.min(viewport.width * 0.15, 218))
  const aboutWindowWidth = isMobileLayout ? leftColumnWidth : leftColumnWidth + 34
  const welcomeWidth = isMobileLayout ? Math.min(110, leftColumnWidth - 8) : 126
  const welcomeHeight = Math.round(welcomeWidth * (55 / 135))
  const BROWSER_CHROME_HEIGHT = isMobileLayout ? MOBILE_BROWSER_CHROME_HEIGHT : 62
  const aboutWindowHeight = isMobileLayout ? 296 : 181
  const playerWidth = isMobileLayout ? Math.min(210, leftColumnWidth) : leftColumnWidth
  const playerWindowHeight = Math.round(132 * (playerWidth / 290))
  const welcomeTop = isMobileLayout ? BROWSER_CHROME_HEIGHT + 14 : Math.round(BROWSER_CHROME_HEIGHT + ((148 - BROWSER_CHROME_HEIGHT - welcomeHeight) / 2))
  const aboutWindowTop = isMobileLayout ? welcomeTop + welcomeHeight + 16 : 148
  const desktopPlayerTop = Math.max(aboutWindowTop + aboutWindowHeight + 430, viewport.height - playerWindowHeight - 28)
  const diaryHeight = isMobileLayout ? 210 : Math.max(154, Math.min(desktopPlayerTop - aboutWindowTop - aboutWindowHeight - 96, 220))
  const diaryTop = isMobileLayout
    ? aboutWindowTop + (measuredHeights.about || aboutWindowHeight) + 28
    : Math.max(aboutWindowTop + aboutWindowHeight + 96, desktopPlayerTop - diaryHeight - 260)
  const playerWindowTop = isMobileLayout
    ? diaryTop + (measuredHeights.diary || diaryHeight) + 52
    : desktopPlayerTop
  const diaryWidth = isMobileLayout ? Math.min(176, leftColumnWidth - 20) : Math.max(Math.min(leftColumnWidth - 34, 132), 106)
  const mobileDiaryLeft = leftColumnX + (playerWidth - diaryWidth) / 2
  const mobileTitleWidth = Math.min(112, Math.round(sizeWidth * 0.29))
  const mobileFolderTop = aboutWindowTop + 74
  const mobileFolderGap = 86
  // Bottom of the placed phone layout, so the page ends right after its last block.
  const mobileLayoutBottom = (() => {
    if (!isMobileLayout || !mobileLayout) return 0
    let b = 0
    // block heights at scale 1 in frame px
    const est = { welcome: 45, about: aboutWindowHeight, title: 30, house: 50, diary: diaryHeight, pin: 30, radio: 34, player: 200, knock: 50 }
    for (const [id, v] of Object.entries(mobileLayout)) {
      if (id === 'folders' || !v || typeof v.y !== 'number') continue
      b = Math.max(b, mobileRefTop + (v.y / 100) * mobileRefH + (est[id] || 80) * (v.s || 1) * mobileK)
    }
    for (const [id, f] of Object.entries(mobileLayout.folders || {})) {
      const t = typeof f?.top === 'string' && f.top.endsWith('%') ? parseFloat(f.top) : null
      // folders are placed by their top edge; the "she is so hot…" label wraps to three lines
      if (t != null) b = Math.max(b, mobileRefTop + (t / 100) * mobileRefH + (id === 'she-is-so-hot' ? 102 : 72) * (f.s || 1) * mobileK)
    }
    return b
  })()
  const mobileContentHeight = isMobileLayout && mobileLayout
    ? Math.max(viewport.height, Math.round(mobileLayoutBottom + 24 * mobileK))
    : Math.max(viewport.height,
      playerWindowTop + (measuredHeights.player || 190) + 32,
      mobileFolderTop + 7 * mobileFolderGap + 200)

  const folderArcLayout = isMobileLayout
    ? ['press', 'writing', 'exhibitions', 'filmmaking', 'research', 'local-group', 'cv', 'she-is-so-hot', 'dollhouse'].map((id, index) => ({
        id,
        left: `${viewport.width - 12 - mobileFolderWidth / 2 - (index % 2 === 0 ? 5 : 0)}px`,
        top: `${mobileFolderTop + index * mobileFolderGap + (id === 'she-is-so-hot' ? 20 : 0)}px`,
      }))
    : [
        { id: 'press', left: '29%', top: '36%' },
        { id: 'writing', left: '37%', top: '34%' },
        { id: 'exhibitions', left: '50%', top: '38%' },
        { id: 'filmmaking', left: '63%', top: '42%' },
        { id: 'research', left: '73%', top: '34%' },
        { id: 'local-group', left: '84%', top: '48%' },
        { id: 'cv', left: '84%', top: '65%' },
        { id: 'she-is-so-hot', left: '29%', top: '60%' },
        { id: 'dollhouse', left: '56%', top: '40%' },
      ]
  const [folderPositions, setFolderPositions] = useState(
    () => new Map(folderArcLayout.map((p) => [p.id, { left: p.left, top: p.top }]))
  )
  const rightStageWidth = `${viewport.width}px`

  useEffect(() => {
    const saved = mobileLayout?.folders
    setFolderPositions(new Map(folderArcLayout.map((p) => [p.id, saved?.[p.id] ?? { left: p.left, top: p.top }])))
  }, [isMobileLayout]) // eslint-disable-line react-hooks/exhaustive-deps

  const startFolderDrag = useCallback((folderId, e) => {
    const tunerDrag = layoutTuner
    if ((isTouch || isMobileLayout) && !tunerDrag) return
    if (e.button !== undefined && e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    draggedFolderRef.current = null
    const container = rightStageRef.current
    if (!container) return
    const containerRect = container.getBoundingClientRect()
    const el = e.currentTarget
    const elRect = el.getBoundingClientRect()
    const startPx = elRect.left + elRect.width / 2 - containerRect.left
    // phone folders are anchored at their top edge, desktop folders at their centre
    const startPy = (isMobileLayout ? elRect.top : elRect.top + elRect.height / 2) - containerRect.top
    const startMx = e.clientX
    const startMy = e.clientY
    let moved = false

    const onMove = (me) => {
      const dx = me.clientX - startMx
      const dy = me.clientY - startMy
      if (!moved && Math.abs(dx) < FOLDER_DRAG_THRESHOLD_PX && Math.abs(dy) < FOLDER_DRAG_THRESHOLD_PX) return
      moved = true
      draggedFolderRef.current = folderId
      // screen px → stage px
      const px = (startPx + dx) / stageScale, py = (startPy + dy) / stageScale
      setFolderPositions((prev) => {
        const next = new Map(prev)
        next.set(folderId, { left: px, top: py, isPx: true })
        return next
      })
      if (tunerDrag) {
        const lp = +(((px * stageScale) / containerRect.width) * 100).toFixed(1)
        const tp = +(isMobileLayout ? ((py - mobileRefTop) / mobileRefH) * 100 : ((py * stageScale) / containerRect.height) * 100).toFixed(2)
        setMobileLayout((prev) => ({ ...(prev ?? {}), folders: { ...((prev ?? {}).folders ?? {}), [folderId]: { left: `${lp}%`, top: `${tp}%`, s: (prev?.folders?.[folderId]?.s ?? 1) } } }))
      }
    }

    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }

    if (tunerDrag) {
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    } else {
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    }
  }, [isTouch, layoutTuner, isMobileLayout, mobileRefH, mobileRefTop, stageScale])

  const folderGestureRef = useRef(null)
  const folderTouch = useCallback((folderId, e) => {
    if (!layoutTuner) return
    const container = rightStageRef.current
    if (!container) return
    e.preventDefault(); e.stopPropagation()
    const rect = container.getBoundingClientRect()
    const t = e.touches
    const cur = folderPositions.get(folderId)
    const el = e.currentTarget
    const er = el.getBoundingClientRect()
    const cx0 = er.left + er.width / 2 - rect.left, cy0 = (isMobileLayout ? er.top : er.top + er.height / 2) - rect.top
    const s0 = mobileLayout?.folders?.[folderId]?.s ?? 1
    if (e.type === 'touchstart' || (folderGestureRef.current && folderGestureRef.current.id !== folderId)) {
      if (t.length >= 2) folderGestureRef.current = { id: folderId, mode: 'pinch', d0: Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY), s0, cx0, cy0 }
      else folderGestureRef.current = { id: folderId, mode: 'drag', sx: t[0].clientX, sy: t[0].clientY, cx0, cy0, s0, moved: false }
      return
    }
    const g = folderGestureRef.current
    if (!g) return
    if (e.type === 'touchmove') {
      let px = g.cx0, py = g.cy0, s = g.s0
      if (t.length >= 2) {
        if (g.mode !== 'pinch') { folderGestureRef.current = { id: folderId, mode: 'pinch', d0: Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY), s0: g.s0, cx0: g.cx0, cy0: g.cy0 }; return }
        s = Math.max(0.3, Math.min(3, g.s0 * Math.hypot(t[1].clientX - t[0].clientX, t[1].clientY - t[0].clientY) / g.d0))
      } else if (g.mode === 'drag') {
        px = g.cx0 + t[0].clientX - g.sx; py = g.cy0 + t[0].clientY - g.sy; g.moved = true
      } else return
      draggedFolderRef.current = folderId
      setFolderPositions((prev) => { const next = new Map(prev); next.set(folderId, { left: px, top: py, isPx: true }); return next })
      const lp = +((px / rect.width) * 100).toFixed(1)
      const tp = +(isMobileLayout ? ((py - mobileRefTop) / mobileRefH) * 100 : (py / rect.height) * 100).toFixed(2)
      setMobileLayout((prev) => ({ ...(prev ?? {}), folders: { ...((prev ?? {}).folders ?? {}), [folderId]: { left: `${lp}%`, top: `${tp}%`, s } } }))
      return
    }
    if (e.type === 'touchend' || e.type === 'touchcancel') {
      if (t.length === 0) { const g2 = folderGestureRef.current; folderGestureRef.current = null; if (g2 && g2.mode === 'drag' && !g2.moved) draggedFolderRef.current = null }
    }
  }, [layoutTuner, isMobileLayout, folderPositions, mobileLayout, mobileRefH, mobileRefTop])

  const updateEditorScrollbar = useCallback(() => {
    const editorContent = editorContentRef.current
    if (!editorContent) return

    const { scrollTop, scrollHeight, clientHeight } = editorContent
    const maxScroll = Math.max(scrollHeight - clientHeight, 0)

    const next = maxScroll > 0
      ? {
          top: (scrollTop / maxScroll) * (100 - Math.max((clientHeight / scrollHeight) * 100, 12)),
          height: Math.max((clientHeight / scrollHeight) * 100, 12),
          enabled: true,
        }
      : {
          top: 0,
          height: 100,
          enabled: false,
        }

    setEditorScrollbar((prev) => {
      if (
        Math.abs(prev.top - next.top) < 0.2 &&
        Math.abs(prev.height - next.height) < 0.2 &&
        prev.enabled === next.enabled
      ) {
        return prev
      }
      return next
    })
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const frame = window.requestAnimationFrame(updateEditorScrollbar)
    return () => window.cancelAnimationFrame(frame)
  }, [updateEditorScrollbar])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    if (viewportOverride) {
      setWindowSize({ width: viewportOverride.width, height: viewportOverride.height })
      const frame = window.requestAnimationFrame(updateEditorScrollbar)
      return () => window.cancelAnimationFrame(frame)
    }

    const onResize = () => {
      setWindowSize({ width: window.innerWidth, height: unzoomedViewportHeight() })
      updateEditorScrollbar()
    }
    onResize()
    window.addEventListener('resize', onResize)
    window.visualViewport?.addEventListener('resize', onResize)
    return () => { window.removeEventListener('resize', onResize); window.visualViewport?.removeEventListener('resize', onResize) }
  }, [updateEditorScrollbar, viewportOverride?.height, viewportOverride?.width])

  useEffect(() => {
    const nextTab = getAboutTabId(activeFolderId)
    setActiveBrowserTab(nextTab)
    setBrowserAddress(getAboutAddress(activeFolderId, nextTab, activeFolderDetailId, activeFolderImageIndex))
  }, [activeFolderDetailId, activeFolderId, activeFolderImageIndex])

  useEffect(() => {
    if (!activeFolderId || !FOLDER_MAP.has(activeFolderId)) return
    onRememberFolderOpen?.(activeFolderId)
  }, [activeFolderId, onRememberFolderOpen])

  const browserTabs = useMemo(() => [
    ABOUT_HOME_TAB,
    ...openedFolderIds
      .map((folderId) => FOLDER_MAP.get(folderId))
      .filter(Boolean)
      .map((folder) => ({
        id: folder.id,
        label: folder.title,
        address: getAboutAddress(folder.id, folder.id),
        kind: 'folder',
        folderId: folder.id,
      })),
  ], [openedFolderIds])

  const activeFolder = activeFolderId ? FOLDER_MAP.get(activeFolderId) ?? null : null
  const isFolderView = Boolean(activeFolder)

  const handleBrowserTabSelect = useCallback((tab) => {
    setActiveBrowserTab(tab.id)
    setBrowserAddress(tab.address)

    if (tab.kind === 'about') {
      if (isMobileLayout) setIsMobileAboutWindowOpen(true)
      onShowAbout()
      return
    }

    if (tab.kind === 'folder' && tab.folderId) {
      onOpenFolder(tab.folderId)
    }
  }, [isMobileLayout, onOpenFolder, onShowAbout])

  const handleFolderOpen = useCallback((folderId) => {
    const folder = FOLDER_MAP.get(folderId)
    if (folder?.externalUrl) {
      window.open(folder.externalUrl, '_blank', 'noopener,noreferrer')
      return
    }
    if (folder?.pageUrl) {
      window.location.assign(folder.pageUrl)
      return
    }

    onRememberFolderOpen?.(folderId)
    setActiveBrowserTab(getAboutTabId(folderId))
    setBrowserAddress(getAboutAddress(folderId, getAboutTabId(folderId)))
    onOpenFolder(folderId)
  }, [onOpenFolder, onRememberFolderOpen])

  const handleFolderRouteOpen = useCallback((folderId, folderDetailId = null, folderImageIndex = null) => {
    onRememberFolderOpen?.(folderId)
    setActiveBrowserTab(getAboutTabId(folderId))
    setBrowserAddress(getAboutAddress(folderId, getAboutTabId(folderId), folderDetailId, folderImageIndex))
    onOpenFolder(folderId, folderDetailId, folderImageIndex)
  }, [onOpenFolder, onRememberFolderOpen])

  const handleFolderClick = useCallback((folderId, e) => {
    if (draggedFolderRef.current === folderId) {
      e.preventDefault()
      e.stopPropagation()
      draggedFolderRef.current = null
      return
    }

    handleFolderOpen(folderId)
  }, [handleFolderOpen])

  const handleDiaryOpen = useCallback(() => {
    handleFolderOpen('diary')
  }, [handleFolderOpen])

  const shouldShowAboutWindow = !isFolderView && (!isMobileLayout || isMobileAboutWindowOpen)

  return (
    <DesktopStageContext.Provider value={desktopStage}>
    <div
      style={stageScale < 1
        // part of the page (not pinned), so pinch-zoom magnifies it like everything else. CSS zoom, not transform:
        // text is laid out and rasterised at its final size, so it stays crisp on retina and when browser-zoomed.
        ? { position: 'absolute', left: 0, top: 0, width: `${viewport.width}px`, height: `${viewport.height}px`, zoom: stageScale, overflow: 'hidden' }
        : { width: '100%', height: '100%', overflowY: isMobileLayout && !isFolderView ? 'auto' : 'hidden', overflowX: 'hidden' }}
    >
    <div
      data-mobile-about={isMobileLayout || undefined}
      style={{
        width: '100%',
        height: isMobileLayout && !isFolderView ? `${mobileContentHeight}px` : '100%',
        backgroundColor: '#fff',
        color: '#000',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* ── Welcome gif (static) ── */}
      {!isFolderView && (
        <TunableBlock {...tbProps} id="welcome" baseLeft={leftColumnX} baseTop={welcomeTop} zIndex={21} pointerEvents="none">
          <img
            src="assets/welcome.webp"
            alt="welcome to my page"
            style={{ width: `${welcomeWidth}px`, maxWidth: `${aboutWindowWidth}px`, height: 'auto', objectFit: 'contain', display: 'block' }}
          />
        </TunableBlock>
      )}

      {/* ── About expanded fullscreen window ── */}
      {isAboutExpanded && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(0,0,0,0.38)',
            backdropFilter: 'blur(2px)',
          }}
          onClick={() => setIsAboutExpanded(false)}
        >
          <div
            style={{
              width: `${Math.min(680, viewport.width * 0.92)}px`,
              maxHeight: `${viewport.height * 0.8}px`,
              borderRadius: '12px',
              overflow: 'hidden',
              boxShadow: '0 36px 100px rgba(0,0,0,0.32), 0 12px 40px rgba(0,0,0,0.18)',
              fontFamily: MAC_LIGHT_FONT_STACK,
              display: 'flex',
              flexDirection: 'column',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Title bar */}
            <div style={{ background: 'linear-gradient(180deg,#e8e8e8 0%,#d0d0d0 100%)', padding: '8px 14px', display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #b0b0b0', flexShrink: 0 }}>
              <button
                type="button"
                aria-label="Close expanded about"
                onClick={() => setIsAboutExpanded(false)}
                style={{ width: isMobileLayout ? '44px' : '12px', height: isMobileLayout ? '44px' : '12px', borderRadius: '50%', background: isMobileLayout ? 'radial-gradient(circle, #ff5f57 0 6px, transparent 7px)' : '#ff5f57', border: isMobileLayout ? 'none' : '0.5px solid #e0443e', padding: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer', flexShrink: 0 }}
              />
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#febc2e', border: '0.5px solid #d4a017', display: 'inline-block' }} />
              <span style={{ width: '12px', height: '12px', borderRadius: '50%', background: '#28c840', border: '0.5px solid #1aab29', display: 'inline-block' }} />
              <span style={{ flex: 1, textAlign: 'center', fontSize: '12px', fontWeight: 500, color: '#333', marginRight: '40px' }}>About</span>
            </div>
            {/* Body */}
            <div
              style={{
                background: '#f5f5f5',
                padding: '28px 36px 36px',
                overflowY: 'auto',
                flex: 1,
                fontSize: '13px',
                fontWeight: 300,
                lineHeight: 1.65,
                color: '#1a1a1a',
                fontFamily: MAC_LIGHT_FONT_STACK,
              }}
              onClick={(event) => {
                const anchor = event.target.closest?.('a')
                if (!anchor) return
                event.preventDefault()
                window.open(anchor.href, '_blank', 'noopener,noreferrer')
              }}
              {...(aboutLayout
                ? { children: <AboutLayoutCanvas layout={aboutLayout} setLayout={setAboutLayout} fontSize={aboutLayout.fontSize} scale={13 / aboutLayout.fontSize} /> }
                : { dangerouslySetInnerHTML: { __html: DEFAULT_ABOUT_HTML.replace(/\n\n/g, '<br /><br />') } })}
            />
          </div>
        </div>
      )}

      {/* ── About window (draggable) ── */}
      {shouldShowAboutWindow && (
        <TunableBlock {...tbProps} id="about" baseLeft={leftColumnX} baseTop={aboutWindowTop} zIndex={21}>
        <div
          ref={aboutMeasureRef}
          style={{
            position: 'relative',
            width: `${aboutWindowWidth}px`,
          }}
          onClick={(event) => event.stopPropagation()}
        >
          <div
            style={{
              width: '100%',
              borderRadius: '8px',
              overflow: 'hidden',
              boxShadow: '0 4px 16px rgba(0,0,0,0.18)',
              fontFamily: MAC_LIGHT_FONT_STACK,
            }}
          >
            {/* Title bar */}
            <div
              style={{ background: 'linear-gradient(180deg,#e8e8e8 0%,#d0d0d0 100%)', padding: '5px 8px', display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #b0b0b0', userSelect: 'none', cursor: 'default', touchAction: 'auto' }}
            >
              {isMobileLayout ? (
                <button
                  type="button"
                  aria-label="Close about window"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    setIsMobileAboutWindowOpen(false)
                  }}
                  style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'radial-gradient(circle, #ff5f57 0 5px, transparent 6px)', border: 'none', display: 'inline-block', flexShrink: 0, padding: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer' }}
                />
              ) : (
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ff5f57', border: '0.5px solid #e0443e', display: 'inline-block' }} />
              )}
              <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#febc2e', border: '0.5px solid #d4a017', display: 'inline-block' }} />
              <button
                type="button"
                aria-label="Expand about window"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  setIsAboutExpanded(true)
                }}
                style={{ width: isMobileLayout ? '32px' : '10px', height: isMobileLayout ? '32px' : '10px', borderRadius: '50%', background: isMobileLayout ? 'radial-gradient(circle, #28c840 0 5px, transparent 6px)' : '#28c840', border: isMobileLayout ? 'none' : '0.5px solid #1aab29', display: 'inline-block', flexShrink: 0, padding: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer' }}
              />
              <span style={{ flex: 1, textAlign: 'center', fontSize: '11px', fontWeight: 500, color: '#333', marginRight: '30px' }}>About</span>
            </div>

            {/* Body */}
            <div style={{ background: '#f5f5f5', position: 'relative', height: isMobileLayout ? `${aboutWindowHeight - 44}px` : '148px' }}>
              <div
                ref={editorContentRef}
                className="classic-textedit-scroll"
                onScroll={updateEditorScrollbar}
                onClick={(event) => {
                  const anchor = event.target.closest?.('a')
                  if (!anchor) return
                  event.preventDefault()
                  event.stopPropagation()
                  window.open(anchor.href, '_blank', 'noopener,noreferrer')
                }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: '#1a1a1a',
                  fontFamily: MAC_LIGHT_FONT_STACK,
                  fontSize: isMobileLayout ? '13.5px' : '9.25px',
                  fontWeight: 300,
                  lineHeight: isMobileLayout ? 1.45 : 1.38,
                  whiteSpace: 'pre-wrap',
                  overflowX: 'hidden',
                  overflowY: 'auto',
                  padding: isMobileLayout ? '10px 12px 12px' : '8px 32px 8px 9px',
                  boxSizing: 'border-box',
                }}
                {...(aboutLayout || aboutEditMode
                  ? { children: <AboutLayoutCanvas layout={aboutLayout} setLayout={setAboutLayout} editable={aboutEditMode} defaultHtml={DEFAULT_ABOUT_HTML} fontSize={isMobileLayout ? 13.5 : 9.25} onResize={updateEditorScrollbar} /> }
                  : { dangerouslySetInnerHTML: { __html: DEFAULT_ABOUT_HTML } })}
              />

              <div
                style={{
                  position: 'absolute',
                  top: '2px',
                  bottom: '2px',
                  right: '3px',
                  width: '14px',
                  pointerEvents: 'none',
                  opacity: editorScrollbar.enabled ? 1 : 0.55,
                  display: isMobileLayout ? 'none' : 'block',
                }}
              >
                <img
                  src="assets/nana_scroll.png"
                  alt=""
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: `${editorScrollbar.top}%`,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    width: '14px',
                    height: `${editorScrollbar.height}%`,
                    objectFit: 'fill',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
        </TunableBlock>
      )}

      {!isFolderView && (isMobileLayout || layoutTuner || mobileLayout?.diary ? (
        <TunableBlock {...tbProps} id="diary" baseLeft={isMobileLayout ? mobileDiaryLeft : leftColumnX + (leftColumnWidth - diaryWidth) / 2} baseTop={diaryTop} zIndex={21}>
          <DiaryDeck compact={false} inline measureRef={diaryMeasureRef} left={0} top={0} width={diaryWidth} availableHeight={diaryHeight} isMobileLayout={isMobileLayout} onOpenDiary={handleDiaryOpen} />
        </TunableBlock>
      ) : (
        <DiaryDeck
          compact={false}
          left={leftColumnX + (leftColumnWidth - diaryWidth) / 2}
          top={diaryTop}
          width={diaryWidth}
          availableHeight={diaryHeight}
          onOpenDiary={handleDiaryOpen}
        />
      ))}

      {/* ── Safety pin (between left col and right stage) ── */}
      {!isFolderView && (isMobileLayout || layoutTuner || mobileLayout?.pin ? (
        <TunableBlock {...tbProps} id="pin" baseLeft={isMobileLayout ? leftColumnX + playerWidth + 8 : leftColumnX + aboutWindowWidth + 24} baseTop={isMobileLayout ? diaryTop + 32 : Math.round(viewport.height * 0.48)} zIndex={isMobileLayout ? 23 : 20} pointerEvents="none">
          <img src="assets/safety-pin.gif" alt="" aria-hidden="true" style={{ width: isMobileLayout ? '28px' : '50px', height: 'auto', objectFit: 'contain', display: 'block' }} />
        </TunableBlock>
      ) : (
        <div style={{ position: 'absolute', left: `${leftColumnX + aboutWindowWidth + 24}px`, top: '48%', zIndex: 20, pointerEvents: 'none' }}>
          <img
            src="assets/safety-pin.gif"
            alt=""
            aria-hidden="true"
            style={{ width: '50px', height: 'auto', objectFit: 'contain' }}
          />
        </div>
      ))}

      {/* ── Radio gif (static) ── */}
      {!isFolderView && (
        <TunableBlock {...tbProps} id="radio" baseLeft={leftColumnX} baseTop={playerWindowTop - 40} zIndex={21} pointerEvents="none">
          <div style={{ width: `${playerWidth}px`, display: 'flex', justifyContent: 'center' }}>
            <img src="assets/radio.gif" alt="" aria-hidden="true" style={{ width: '42px', height: 'auto', objectFit: 'contain' }} />
          </div>
        </TunableBlock>
      )}

      {/* ── Player (draggable) ── */}
      {!isFolderView && (
        <TunableBlock {...tbProps} id="player" baseLeft={leftColumnX} baseTop={playerWindowTop} zIndex={35}>
          <div ref={playerMeasureRef} style={{ width: `${playerWidth}px` }} onClick={(event) => event.stopPropagation()}>
            <TinyPlayer width={playerWidth} isMobileLayout={isMobileLayout} />
          </div>
        </TunableBlock>
      )}

      {layoutTuner && !isFolderView && (
        <MobileLayoutTunerPanel layout={mobileLayout} setLayout={setMobileLayout} ids={['welcome', 'about', 'diary', 'pin', 'radio', 'player', 'title', 'house', 'knock']} folderIds={folderArcLayout.map((p) => p.id)} />
      )}

      {/* ── Right stage ── */}
      <div
        ref={rightStageRef}
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: rightStageWidth,
          height: '100%',
          zIndex: 8,
        }}
      >
        {/* Browser tabs */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            width: '100%',
            zIndex: 10,
          }}
        >
          <AboutBrowserChrome
            tabs={browserTabs}
            activeTabId={activeBrowserTab}
            addressValue={browserAddress}
            onSelectTab={handleBrowserTabSelect}
            onBack={onBrowserBack}
            onForward={onBrowserForward}
            onReload={onBrowserReload}
            canGoBack={canBrowserGoBack}
            canGoForward={canBrowserGoForward}
            isMobileLayout={isMobileLayout}
          />
        </div>

        {/* Title banner + subtitle */}
        {!isFolderView && (
          <TunableBlock {...tbProps} id="title" baseLeft={isMobileLayout ? viewport.width - 12 - mobileTitleWidth - 40 : viewport.width / 2 - 110} baseTop={isMobileLayout ? 108 : 112} zIndex={12} pointerEvents="none" passthrough={!isMobileLayout && !layoutTuner && !mobileLayout?.title}>
          <div
            style={{
              position: isMobileLayout || layoutTuner || mobileLayout?.title ? 'relative' : 'absolute',
              top: isMobileLayout || layoutTuner || mobileLayout?.title ? 0 : '112px',
              left: isMobileLayout || layoutTuner || mobileLayout?.title ? 0 : '50%',
              right: 'auto',
              transform: isMobileLayout || layoutTuner || mobileLayout?.title ? 'none' : 'translateX(-50%)',
              zIndex: 12,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '3px',
              pointerEvents: 'none',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              <img
                src="assets/zodiac.gif"
                alt=""
                aria-hidden="true"
                style={{ width: isMobileLayout ? '16px' : '23px', height: 'auto', objectFit: 'contain' }}
              />
              <img
                src="assets/shelestvetrovki-glitter.gif"
                alt="shelestvetrovki"
                style={{ width: isMobileLayout ? `${mobileTitleWidth}px` : `${Math.min(172, viewport.width * 0.144)}px`, height: 'auto', objectFit: 'contain' }}
              />
              <img
                src="assets/7ADo.gif"
                alt=""
                aria-hidden="true"
                style={{ width: isMobileLayout ? '20px' : '23px', height: 'auto', objectFit: 'contain' }}
              />
            </div>
          </div>
          </TunableBlock>
        )}

        {(!isFolderView || activeFolderId === 'she-is-so-hot') && (
          <TunableBlock {...tbProps} id="house" baseLeft={isMobileLayout ? viewport.width - 12 - 44 : viewport.width - 18 - 51} baseTop={isMobileLayout ? 152 : (activeFolderId === 'she-is-so-hot' ? 104 : 92)} zIndex={13} passthrough={isFolderView || (!isMobileLayout && !layoutTuner && !mobileLayout?.house)}>
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Go back home"
            className="cursor-pointer"
            style={{
              position: !isFolderView && (isMobileLayout || layoutTuner || mobileLayout?.house) ? 'relative' : 'absolute',
              top: !isFolderView && (isMobileLayout || layoutTuner || mobileLayout?.house) ? 0 : (activeFolderId === 'she-is-so-hot' ? '104px' : '92px'),
              right: !isFolderView && (isMobileLayout || layoutTuner || mobileLayout?.house) ? 'auto' : '18px',
              zIndex: 13,
              border: 'none',
              background: 'transparent',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <img
              src={ABOUT_HOME_GIF}
              alt="home"
              draggable={false}
              className="cursor-pointer"
              style={{ width: isMobileLayout ? '44px' : '51px', height: 'auto', display: 'block', objectFit: 'contain', cursor: 'pointer' }}
            />
          </button>
          </TunableBlock>
        )}

        {/* Knock knock button */}
        {!isFolderView && (
          <TunableBlock {...tbProps} id="knock" baseLeft={viewport.width - 16 - (isMobileLayout ? 72 : 100)} baseTop={(isMobileLayout ? mobileContentHeight : viewport.height) - 16 - (isMobileLayout ? 90 : 120)} zIndex={22} passthrough={!isMobileLayout && !layoutTuner && !mobileLayout?.knock}>
          <a
            href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('knock knock')}`}
            onClick={(e) => { if (layoutTuner) e.preventDefault() }}
            style={{
              position: isMobileLayout || layoutTuner || mobileLayout?.knock ? 'relative' : 'absolute',
              right: isMobileLayout || layoutTuner || mobileLayout?.knock ? 'auto' : '16px',
              bottom: isMobileLayout || layoutTuner || mobileLayout?.knock ? 'auto' : '16px',
              zIndex: 22,
              width: isMobileLayout ? '72px' : '100px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <img
              src="assets/envelope.gif"
              alt="knock knock"
              style={{ width: isMobileLayout ? '40px' : '56px', height: 'auto', objectFit: 'contain' }}
            />
            <img
              src="assets/knock-knock.gif"
              alt="knock knock"
              style={{ width: isMobileLayout ? '72px' : '100px', height: 'auto', objectFit: 'contain' }}
            />
          </a>
          </TunableBlock>
        )}

        {/* site credit, bottom centre of the hub */}
        {!isFolderView && !layoutTuner && (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: `${(isMobileLayout ? mobileContentHeight : viewport.height) - 24}px`,
              transform: 'translateX(-50%)',
              zIndex: 22,
              fontSize: '10px',
              fontWeight: 300,
              color: '#9a9a9a',
              whiteSpace: 'nowrap',
              letterSpacing: '0.02em',
            }}
          >
            coded by <a href="https://frido.ai" target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline', textUnderlineOffset: '2px' }}>Friedrich</a>
          </div>
        )}

        {isFolderView && activeFolderId === 'she-is-so-hot' && (
          <div style={{ position: 'absolute', top: isMobileLayout ? '98px' : '62px', left: 0, right: 0, height: '30px', zIndex: 10 }}>
            <RoomTickerBar onOpenSubmit={() => handleFolderRouteOpen('submit-room')} embedded />
          </div>
        )}

        {isFolderView && activeFolder && (
          <div
            style={{
              position: 'absolute',
              top: isMobileLayout ? (activeFolderId === 'she-is-so-hot' ? '128px' : '104px') : (activeFolderId === 'she-is-so-hot' ? '92px' : '86px'),
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 9,
              overflow: 'hidden',
            }}
          >
            <AboutFolderContent
              folder={activeFolder}
              activeFolderDetailId={activeFolderDetailId}
              activeFolderImageIndex={activeFolderImageIndex}
              onOpenFolderRoute={handleFolderRouteOpen}
              isMobileLayout={isMobileLayout}
            />
          </div>
        )}

        {/* Folders */}
        {!isFolderView && folderArcLayout.map((placement) => {
          const folder = FOLDER_MAP.get(placement.id)
          if (!folder) return null
          const saved = isMobileLayout ? mobileLayout?.folders?.[folder.id] : null
          const pos = isMobileLayout && !layoutTuner
            ? (saved ? { left: saved.left, top: saved.top } : placement)
            : folderPositions.get(folder.id) ?? placement
          // On mobile the layout's % values are relative to the phone frame (what Nana saw while placing), not the tall page.
          const pct = (v) => (typeof v === 'string' && v.endsWith('%') ? parseFloat(v) : null)
          const posLeft = pos.isPx ? `${pos.left}px` : (isMobileLayout && pct(pos.left) != null ? `${(pct(pos.left) / 100) * viewport.width}px` : pos.left)
          const posTop = pos.isPx ? `${pos.top}px` : (isMobileLayout && pct(pos.top) != null ? `${mobileRefTop + (pct(pos.top) / 100) * mobileRefH}px` : pos.top)
          const folderScale = isMobileLayout && saved?.s ? saved.s : 1

          return (
            <button
              key={folder.id}
              type="button"
              onMouseDown={isMobileLayout && !layoutTuner ? undefined : (e) => startFolderDrag(folder.id, e)}
              onTouchStart={isMobileLayout && !layoutTuner ? undefined : (e) => folderTouch(folder.id, e)}
              onTouchMove={isMobileLayout && !layoutTuner ? undefined : (e) => folderTouch(folder.id, e)}
              onTouchEnd={isMobileLayout && !layoutTuner ? undefined : (e) => folderTouch(folder.id, e)}
              onTouchCancel={isMobileLayout && !layoutTuner ? undefined : (e) => folderTouch(folder.id, e)}
              onClick={(e) => { if (layoutTuner) { e.preventDefault(); return } handleFolderClick(folder.id, e) }}
              onWheel={(e) => {
                if (!layoutTuner) return
                e.preventDefault(); e.stopPropagation()
                const cur = mobileLayout?.folders?.[folder.id]
                const s0 = cur?.s ?? 1
                const s1 = Math.max(0.3, Math.min(3, s0 * Math.exp(-e.deltaY * 0.002)))
                const posNow = folderPositions.get(folder.id) ?? placement
                setMobileLayout((prev) => ({ ...(prev ?? {}), folders: { ...((prev ?? {}).folders ?? {}), [folder.id]: { left: typeof posNow.left === 'number' ? `${(posNow.left / (rightStageRef.current?.clientWidth || 1) * 100).toFixed(1)}%` : posNow.left, top: typeof posNow.top === 'number' ? `${(posNow.top / (rightStageRef.current?.clientHeight || 1) * 100).toFixed(1)}%` : posNow.top, s: s1 } } }))
              }}
              className={isMobileLayout ? "cursor-pointer" : "cursor-grab"}
              style={{
                position: 'absolute',
                left: posLeft,
                top: posTop,
                // phone: anchored at the top edge, so a long label grows downwards instead of into the folder above
                transform: isMobileLayout
                  ? `translate(-50%, 0) scale(${(mobileLayout?.folders?.[folder.id]?.s ?? 1) * mobileK})`
                  : `translate(-50%, -50%) scale(${mobileLayout?.folders?.[folder.id]?.s ?? 1})`,
                transformOrigin: isMobileLayout ? 'top center' : undefined,
                zIndex: 25,
                outline: layoutTuner ? '1px dashed #ff2fd6' : 'none',
                touchAction: layoutTuner ? 'none' : 'auto',
                border: '1px solid transparent',
                background: 'transparent',
                borderRadius: '3px',
                padding: isMobileLayout ? '8px 6px' : '6px 8px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: isMobileLayout ? '4px' : '6px',
                width: isMobileLayout ? `${mobileFolderWidth}px` : '92px',
                cursor: 'inherit',
                userSelect: 'none',
              }}
            >
              <img
                src={folder.icon ?? DEFAULT_FOLDER_ICON}
                onError={(e) => { if (e.currentTarget.src !== DEFAULT_FOLDER_ICON) e.currentTarget.src = DEFAULT_FOLDER_ICON }}
                alt={`${folder.label} folder`}
                draggable={false}
                style={{ width: isMobileLayout ? '44px' : '68px', height: isMobileLayout ? '36px' : '56px', objectFit: 'contain' }}
              />
              <span
                style={{
                  fontFamily: MAC_LIGHT_FONT_STACK,
                  fontSize: isMobileLayout ? '12px' : '13px',
                  fontWeight: 300,
                  color: '#111',
                  textAlign: 'center',
                  lineHeight: isMobileLayout ? 1.25 : 1.1,
                }}
              >
                {folder.label}
              </span>
            </button>
          )
        })}
      </div>
    </div>
    </div>
    </DesktopStageContext.Provider>
  )
}

const TUMBLR_AVATAR = 'https://api.tumblr.com/v2/blog/shelestvetrovki/avatar/64'

function TumblrPostCard({ post }) {
  const postUrl = post.link

  const handleAction = (e) => {
    e.preventDefault()
    window.open(postUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <article
      style={{
        background: '#fff',
        borderRadius: '3px',
        marginBottom: '20px',
        overflow: 'hidden',
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
      }}
    >
      {/* Header */}
      <div style={{ padding: '12px 14px 10px', display: 'flex', alignItems: 'center', gap: '10px' }}>
        <a href={postUrl} target="_blank" rel="noopener noreferrer" style={{ flexShrink: 0 }}>
          <img
            src={TUMBLR_AVATAR}
            alt="shelestvetrovki"
            style={{ width: '34px', height: '34px', borderRadius: '3px', display: 'block', background: '#e0e0e0' }}
            onError={(e) => { e.target.style.background = '#ccc' }}
          />
        </a>
        <div>
          <a
            href={postUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontWeight: 400, fontSize: '13px', color: '#001935', textDecoration: 'none', fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif' }}
          >
            {post.is_reblog && post.reblog_from ? post.reblog_from : 'shelestvetrovki'}
          </a>
          {post.is_reblog && (
            <div style={{ fontSize: '11px', color: '#9299a1', fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif' }}>
              via <a href={post.reblog_url || postUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#9299a1' }}>shelestvetrovki</a>
            </div>
          )}
        </div>
      </div>

      {/* Image rows */}
      {post.rows && post.rows.length > 0 && (
        <div>
          {post.rows.map((row, rowIdx) => (
            <div
              key={rowIdx}
              style={{
                display: 'flex',
                gap: '2px',
                marginBottom: rowIdx < post.rows.length - 1 ? '2px' : '0',
              }}
            >
              {row.map((src, imgIdx) => (
                <a
                  key={imgIdx}
                  href={postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ flex: 1, minWidth: 0, display: 'block' }}
                >
                  <img
                    src={src}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    style={{
                      display: 'block',
                      width: '100%',
                      height: 'auto',
                      objectFit: 'cover',
                      maxHeight: row.length > 1 ? '280px' : '600px',
                    }}
                  />
                </a>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Caption / text */}
      {post.text && (
        <div
          style={{
            padding: '12px 14px',
            fontSize: '13px',
            lineHeight: 1.6,
            color: '#444',
            fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif',
          }}
        >
          {post.text}
        </div>
      )}

      {/* Action bar */}
      <div
        style={{
          padding: '8px 14px',
          borderTop: '1px solid #f0f0f0',
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
        }}
      >
        {[
          { label: '↺', title: 'Reblog' },
          { label: '♡', title: 'Like' },
        ].map(({ label, title }) => (
          <button
            key={title}
            type="button"
            title={title}
            onClick={handleAction}
            style={{
              background: 'none',
              border: 'none',
              padding: '4px 0',
              cursor: 'pointer',
              fontSize: '15px',
              color: '#9299a1',
              fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif',
            }}
          >
            {label}
          </button>
        ))}
        <a
          href={postUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            marginLeft: 'auto',
            fontSize: '11px',
            color: '#9299a1',
            textDecoration: 'none',
            fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif',
          }}
        >
          {new Date(post.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </a>
      </div>
    </article>
  )
}

const DIARY_PAGE_SIZE = 10

function DiaryTumblrFeed({ plainPageStyle }) {
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [visible, setVisible] = useState(DIARY_PAGE_SIZE)

  useEffect(() => {
    fetch('/tumblr-feed.json')
      .then((r) => r.ok ? r.json() : Promise.reject())
      .then((data) => { setPosts(data.posts ?? []); setLoading(false) })
      .catch(() => setLoading(false))
  }, [])

  const visiblePosts = posts.slice(0, visible)
  const hasMore = visible < posts.length

  return (
    <div
      style={{
        ...plainPageStyle,
        background: '#b3b7b7',
        overflowY: 'auto',
        padding: '20px 0 80px',
        height: '100%',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: '540px', margin: '0 auto', padding: '0 12px' }}>
        {loading && (
          <div style={{ color: 'rgba(0,0,0,0.4)', fontSize: '13px', textAlign: 'center', paddingTop: '40px', fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif' }}>
            loading...
          </div>
        )}
        {!loading && posts.length === 0 && (
          <div style={{ color: 'rgba(0,0,0,0.4)', fontSize: '13px', textAlign: 'center', paddingTop: '40px', fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif' }}>
            no posts
          </div>
        )}
        {visiblePosts.map((post) => (
          <TumblrPostCard key={post.id || post.link} post={post} />
        ))}
        {!loading && hasMore && (
          <div style={{ textAlign: 'center', paddingTop: '8px' }}>
            <button
              type="button"
              onClick={() => setVisible((v) => v + DIARY_PAGE_SIZE)}
              style={{
                background: 'rgba(255,255,255,0.5)',
                border: '1px solid rgba(0,0,0,0.15)',
                borderRadius: '3px',
                color: 'rgba(0,0,0,0.6)',
                fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif',
                fontSize: '13px',
                padding: '10px 28px',
                cursor: 'pointer',
              }}
            >
              load more
            </button>
          </div>
        )}
        {!loading && !hasMore && posts.length > 0 && (
          <div style={{ textAlign: 'center', paddingTop: '16px' }}>
            <a
              href="https://www.tumblr.com/shelestvetrovki"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: 'rgba(0,0,0,0.35)',
                fontFamily: 'Helvetica Neue, Helvetica, Arial, sans-serif',
                fontSize: '12px',
                textDecoration: 'none',
              }}
            >
              view on tumblr →
            </a>
          </div>
        )}
      </div>
    </div>
  )
}
const ARCHIVE_TAGS_VERSION = '9'
function ArchiveMapFolder({ isMobileLayout }) {
  const [tags, setTags] = useState(null)
  useEffect(() => {
    fetch(`archive-tags.json?v=${ARCHIVE_TAGS_VERSION}`)
      .then((r) => (r.ok ? r.json() : {}))
      .then(setTags)
      .catch(() => setTags({}))
  }, [])
  if (tags === null) {
    return <div style={{ padding: '24px', fontSize: '13px', fontWeight: 300, color: '#666' }}>loading archive…</div>
  }
  return <ArchiveMap images={OPEN_ARCHIVE_IMAGES} tags={tags} isMobileLayout={isMobileLayout} />
}

// v2: phone positions are relative to the fixed design frame and folders to their top edge; v1 copies are ignored
const MOBILE_LAYOUT_KEY = 'shelest-mobile-layout-v2'
const DESKTOP_LAYOUT_KEY = 'shelest-desktop-layout-v1'
// Nana's desktop layout (from the ?layout=1 tuner). x,y = % of viewport, s = scale; folders = centre in % of the stage.
const DESKTOP_LAYOUT_DEFAULT = {
  welcome: { x: 1.89, y: 9.73, s: 1.2 },
  about: { x: 1.8, y: 17.97, s: 1.3 },
  diary: { x: 7.88, y: 47.9, s: 0.8 },
  radio: { x: 3.66, y: 77.26, s: 1 },
  player: { x: 3.44, y: 83.03, s: 1.1 },
  knock: { x: 92.36, y: 90.97, s: 1.1 },
  house: { x: 94.8, y: 7.64, s: 1.4 },
  title: { x: 44.66, y: 9.53, s: 1 },
  pin: { x: 22.18, y: 14.65, s: 1 },
  folders: {
    writing: { left: '64.2%', top: '61.93%', s: 1 },
    exhibitions: { left: '81.9%', top: '55.46%', s: 1 },
    press: { left: '31.7%', top: '67.86%', s: 1 },
    'she-is-so-hot': { left: '73.1%', top: '29.72%', s: 1 },
    filmmaking: { left: '47.5%', top: '63.08%', s: 1 },
    research: { left: '38.7%', top: '41.75%', s: 1 },
    'local-group': { left: '92.6%', top: '32.53%', s: 1 },
    cv: { left: '92%', top: '75.77%', s: 1 },
    dollhouse: { left: '56%', top: '40%', s: 1 },
  },
}
// Phone layouts are placed in the frame of Nana's iPhone: 390 px wide, 669 px of visible page with Safari's bars
// shown. On other phones the frame scales with the screen width below the fixed browser bar.
const MOBILE_DESIGN_WIDTH = 390
const MOBILE_DESIGN_HEIGHT = 669
const MOBILE_BROWSER_CHROME_HEIGHT = 98
// Nana's mobile layout, in % of that frame: x / left of its width, y / top of its height (top-left of a block,
// top-centre of a folder), s = scale. welcome, title, house and about are where she put them in the ?layout=1
// tuner on Oct 14. Below them: one left column centred under the about window (diary, radio, player at about's
// width) and one straight folder column with folders 20% bigger at an equal step, knock knock at its foot.
const MOBILE_LAYOUT_DEFAULT = {
  knock: { x: 72.31, y: 157.25, s: 1.4 },
  player: { x: 2.31, y: 136.32, s: 1 },
  radio: { x: 2.31, y: 129.75, s: 1 },
  diary: { x: 5.13, y: 84.75, s: 1.2 },
  about: { x: 1.79, y: 37.37, s: 0.9 },
  welcome: { x: 1.28, y: 15.99, s: 1 },
  title: { x: 20.77, y: 33.78, s: 1 },
  pin: { x: 55.9, y: 88.49, s: 1 },
  house: { x: 85.64, y: 14.2, s: 1.3 },
  folders: {
    press: { left: '88.2%', top: '108.52%', s: 1 },
    filmmaking: { left: '88.2%', top: '86.1%', s: 1 },
    research: { left: '88.7%', top: '52.62%', s: 1 },
    'she-is-so-hot': { left: '88.7%', top: '36.92%', s: 1 },
    exhibitions: { left: '88.5%', top: '74.89%', s: 1 },
    writing: { left: '88.2%', top: '97.31%', s: 1 },
    'local-group': { left: '88.7%', top: '63.83%', s: 1 },
    cv: { left: '87.9%', top: '119.73%', s: 1 },
    dollhouse: { left: '88.2%', top: '130.94%', s: 1 },
  },
}

function isLayoutTunerEnabled() {
  if (typeof window === 'undefined') return false
  try { return new URLSearchParams(window.location.search).get('layout') === '1' } catch { return false }
}
// A browser-saved layout only applies while the tuner (?layout=1) is open; everyone else — including
// Nana after she sends the JSON — sees the shipped defaults.
function loadMobileLayout() {
  if (isLayoutTunerEnabled()) { try { const raw = localStorage.getItem(MOBILE_LAYOUT_KEY); if (raw) return JSON.parse(raw) } catch { /* ignore */ } }
  return MOBILE_LAYOUT_DEFAULT
}
function loadDesktopLayout() {
  if (isLayoutTunerEnabled()) { try { const raw = localStorage.getItem(DESKTOP_LAYOUT_KEY); if (raw) return JSON.parse(raw) } catch { /* ignore */ } }
  return DESKTOP_LAYOUT_DEFAULT
}

// Wraps a positioned block on mobile so it can be dragged / scaled in tuner mode, and applies saved overrides.
// refW/refH/refTop/frameScale map the phone frame onto the page (see MOBILE_DESIGN_WIDTH); without them the
// layout is relative to the window, as on desktop.
function TunableBlock({ id, layout, tuner, onChange, mobile = true, passthrough = false, baseLeft, baseTop, zIndex = 21, children, pointerEvents = 'auto', position = 'fixed', refW, refH, refTop = 0, frameScale = 1, pointerScale = 1, cssZoom = false }) {
  const ov = mobile ? layout?.[id] : null
  const active = mobile && tuner && !passthrough
  const onWheel = (e) => {
    if (!active) return
    e.preventDefault(); e.stopPropagation()
    const cur = latestRef.current
    const k = Math.exp(-e.deltaY * 0.002)
    const sNext = Math.max(0.3, Math.min(3, cur.scale * k))
    const kk = sNext / cur.scale
    // scale around the cursor
    const cx = e.clientX / pointerScale, cy = e.clientY / pointerScale
    const nx = cx - (cx - cur.left) * kk
    const ny = cy - (cy - cur.top) * kk
    onChange(id, { x: (nx / vw) * 100, y: (ny / vh) * 100, s: sNext })
  }
  const vw = refW ?? (typeof window !== 'undefined' ? window.innerWidth : 390)
  const vh = refH ?? (typeof window !== 'undefined' ? window.innerHeight : 800)
  const left = ov ? (ov.x / 100) * vw : baseLeft
  const top = ov ? refTop + (ov.y / 100) * vh : baseTop
  const layoutScale = ov?.s ?? 1
  const scale = layoutScale * frameScale
  const dragRef = useRef(null)
  const startDrag = (e) => {
    if (!active) return
    e.preventDefault(); e.stopPropagation()
    const t = e.touches ? e.touches[0] : e
    dragRef.current = { sx: t.clientX / pointerScale, sy: t.clientY / pointerScale, ox: left, oy: top }
    const move = (ev) => {
      const p = ev.touches ? ev.touches[0] : ev
      const d = dragRef.current; if (!d) return
      onChange(id, { x: ((d.ox + p.clientX / pointerScale - d.sx) / vw) * 100, y: ((d.oy + p.clientY / pointerScale - d.sy - refTop) / vh) * 100, s: layoutScale })
    }
    const up = () => { dragRef.current = null; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', up) }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    window.addEventListener('touchmove', move, { passive: false }); window.addEventListener('touchend', up)
  }
  if (passthrough) return children
  // Desktop scales with CSS zoom: transform: scale() is drawn as a bitmap stretched afterwards, which blurs the text
  // (Safari, composited scroll areas). zoom also multiplies the block's own left/top, hence the division.
  const zoomed = cssZoom && scale !== 1
  return (
    <div
      onPointerDown={active ? startDrag : undefined}
      style={{ position, left: zoomed ? left / scale : left, top: zoomed ? top / scale : top, zIndex: active ? 500 : zIndex, zoom: zoomed ? scale : undefined, transform: !cssZoom && scale !== 1 ? `scale(${scale})` : undefined, transformOrigin: 'top left', pointerEvents: active ? 'auto' : pointerEvents, outline: active ? '1px dashed #ff2fd6' : 'none', touchAction: active ? 'none' : 'auto' }}
    >
      {children}
      {active && (
        <div style={{ position: 'absolute', left: 0, top: -18, fontFamily: 'monospace', fontSize: '10px', background: '#ff2fd6', color: '#fff', padding: '1px 5px', borderRadius: '4px', whiteSpace: 'nowrap', pointerEvents: 'none' }}>{id} ×{scale.toFixed(2)}</div>
      )}
    </div>
  )
}

function MobileLayoutTunerPanel({ layout, setLayout, ids, folderIds = [] }) {
  const [active, setActive] = useState(ids[0])
  const [copied, setCopied] = useState(false)
  const [open, setOpen] = useState(true)
  const [collapsed, setCollapsed] = useState(false)
  const [pos, setPos] = useState(() => ({ left: 8, top: Math.round((typeof window !== 'undefined' ? window.innerHeight : 669) / 2 + 40) }))
  const panelRef = useRef(null)
  const handleRef = useRef(null)
  const dragRef = useRef(null)
  const clampPos = useCallback((left, top) => {
    const el = panelRef.current
    const w = el?.offsetWidth ?? 44
    const h = el?.offsetHeight ?? 44
    return {
      left: Math.round(Math.max(0, Math.min(window.innerWidth - w, left))),
      top: Math.round(Math.max(0, Math.min(window.innerHeight - h, top))),
    }
  }, [])
  // keep the panel / round button inside the viewport after collapsing, expanding or resizing
  useLayoutEffect(() => {
    const fit = () => setPos((p) => {
      const n = clampPos(p.left, p.top)
      return n.left === p.left && n.top === p.top ? p : n
    })
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [collapsed, open, clampPos])
  // grab bar / round button drag: native listeners so touchmove can be non-passive and preventDefault works
  useEffect(() => {
    const el = handleRef.current
    if (!el) return undefined
    const start = (x, y) => { dragRef.current = { x, y, left: pos.left, top: pos.top, moved: false } }
    const move = (x, y) => {
      const d = dragRef.current
      if (!d) return
      const dx = x - d.x
      const dy = y - d.y
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) d.moved = true
      if (d.moved) setPos(clampPos(d.left + dx, d.top + dy))
    }
    const end = () => {
      const d = dragRef.current
      dragRef.current = null
      if (d && !d.moved && collapsed) setCollapsed(false)
    }
    const onTouchStart = (e) => {
      if (e.target.closest?.('button') && !collapsed) return
      e.stopPropagation()
      const t = e.touches[0]
      if (t) start(t.clientX, t.clientY)
    }
    const onTouchMove = (e) => {
      if (!dragRef.current) return
      e.stopPropagation()
      e.preventDefault()
      const t = e.touches[0]
      if (t) move(t.clientX, t.clientY)
    }
    const onTouchEnd = (e) => {
      if (!dragRef.current) return
      e.stopPropagation()
      e.preventDefault()
      end()
    }
    const onMouseDown = (e) => {
      if (e.button !== 0 || (e.target.closest?.('button') && !collapsed)) return
      e.stopPropagation()
      e.preventDefault()
      start(e.clientX, e.clientY)
    }
    const onMouseMove = (e) => { if (dragRef.current) { e.preventDefault(); move(e.clientX, e.clientY) } }
    const onMouseUp = () => { if (dragRef.current) end() }
    el.addEventListener('touchstart', onTouchStart, { passive: false })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: false })
    el.addEventListener('touchcancel', onTouchEnd, { passive: false })
    el.addEventListener('mousedown', onMouseDown)
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
      el.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [collapsed, pos.left, pos.top, clampPos])
  const isFolder = folderIds.includes(active)
  const cur = isFolder ? layout?.folders?.[active] : layout?.[active]
  const bump = (ds) => setLayout((prev) => {
    const base = prev ?? {}
    if (isFolder) {
      const f = base.folders?.[active] ?? {}
      return { ...base, folders: { ...(base.folders ?? {}), [active]: { left: f.left, top: f.top, s: Math.max(0.3, Math.min(3, (f.s ?? 1) + ds)) } } }
    }
    const c = base[active]
    return { ...base, [active]: { x: c?.x ?? 5, y: c?.y ?? 20, s: Math.max(0.3, Math.min(3, (c?.s ?? 1) + ds)) } }
  })
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]')
    const prev = meta?.getAttribute('content')
    meta?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    return () => { if (meta && prev) meta.setAttribute('content', prev) }
  }, [])
  const btn = { border: '1px solid #fff', background: 'transparent', color: '#fff', borderRadius: '6px', padding: '4px 8px', fontFamily: 'monospace', fontSize: '11px', touchAction: 'manipulation' }
  const stopEvents = {
    onPointerDown: (e) => e.stopPropagation(),
    onTouchStart: (e) => e.stopPropagation(),
    onTouchMove: (e) => { e.stopPropagation(); e.preventDefault() },
    onClick: (e) => e.stopPropagation(),
  }
  if (collapsed) {
    return (
      <div
        ref={(el) => { panelRef.current = el; handleRef.current = el }}
        {...stopEvents}
        role="button"
        aria-label="expand layout panel"
        style={{ position: 'fixed', left: pos.left, top: pos.top, zIndex: 600, width: 44, height: 44, borderRadius: '50%', background: 'rgba(15,8,30,0.95)', border: '2px solid #ff2fd6', boxSizing: 'border-box', color: '#ff2fd6', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'monospace', fontSize: '11px', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'none' }}
      >
        ⠿
      </div>
    )
  }
  return (
    <div
      ref={panelRef}
      {...stopEvents}
      style={{ position: 'fixed', left: pos.left, top: pos.top, width: 'calc(100vw - 16px)', boxSizing: 'border-box', zIndex: 600, background: 'rgba(15,8,30,0.95)', color: '#fff', borderRadius: '10px', padding: '8px', fontFamily: 'monospace', fontSize: '11px', touchAction: 'none', overscrollBehavior: 'contain' }}
    >
      <div
        ref={handleRef}
        style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: '-8px -8px 6px', padding: '4px 4px 4px 8px', cursor: 'grab', userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'none' }}
      >
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
          <div style={{ width: 44, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.5)' }} />
        </div>
        <button type="button" aria-label="collapse layout panel" onClick={(e) => { e.stopPropagation(); setCollapsed(true) }} style={{ ...btn, padding: '2px 8px' }}>●</button>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <span style={{ color: '#ff2fd6' }}>layout · {active}</span>
        <button type="button" onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); setOpen((o) => !o) }} style={btn}>{open ? 'свернуть' : 'развернуть'}</button>
      </div>
      {open && <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap', marginBottom: '6px', maxHeight: '64px', overflowY: 'auto' }}>
        {[...ids, ...folderIds].map((id) => <button key={id} type="button" onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); setActive(id) }} style={{ ...btn, background: active === id ? '#ff2fd6' : 'transparent', borderColor: active === id ? '#ff2fd6' : '#fff' }}>{id}</button>)}
      </div>}
      <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ opacity: 0.7 }}>1 палец — двигать · 2 пальца (щипок) — размер · или:</span>
        <button type="button" onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); bump(-0.1) }} style={btn}>−</button>
        <button type="button" onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); bump(0.1) }} style={btn}>+</button>
        <button
          type="button"
          onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); const j = JSON.stringify(layout ?? {}); navigator.clipboard?.writeText(j).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }); try { localStorage.setItem(MOBILE_LAYOUT_KEY, j) } catch { /* ignore */ } }}
          style={{ ...btn, background: '#ff2fd6', borderColor: '#ff2fd6', marginLeft: 'auto' }}
        >
          {copied ? 'скопировано ✓' : 'copy layout'}
        </button>
        <button type="button" onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); setLayout(null); try { localStorage.removeItem(MOBILE_LAYOUT_KEY) } catch { /* ignore */ } }} style={btn}>reset</button>
      </div>
      {open && <textarea readOnly value={JSON.stringify(layout ?? {})} style={{ width: '100%', boxSizing: 'border-box', marginTop: '6px', height: '46px', background: 'rgba(255,255,255,0.08)', color: '#fff', border: 'none', borderRadius: '6px', fontFamily: 'monospace', fontSize: '10px' }} onFocus={(e) => e.target.select()} />}
    </div>
  )
}

function DraggableFolderIcon({ label, onOpen, initial = { x: 24, y: 24 }, inline = false }) {
  const stage = useDesktopStage()
  const [pos, setPos] = useState(initial)
  const dragRef = useRef(null)

  const startDrag = (clientX, clientY) => {
    dragRef.current = { startX: clientX, startY: clientY, originX: pos.x, originY: pos.y, moved: false }
  }
  const onMove = (clientX, clientY) => {
    const d = dragRef.current
    if (!d) return
    const dx = clientX - d.startX
    const dy = clientY - d.startY
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) d.moved = true
    if (!inline) setPos({ x: Math.max(0, d.originX + dx / stage.scale), y: Math.max(0, d.originY + dy / stage.scale) })
  }
  const endDrag = () => {
    const d = dragRef.current
    dragRef.current = null
    if (d && !d.moved) onOpen?.()
  }

  useEffect(() => {
    if (inline) return undefined
    const mm = (e) => onMove(e.clientX, e.clientY)
    const mu = () => endDrag()
    const tm = (e) => { if (e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY) }
    window.addEventListener('mousemove', mm)
    window.addEventListener('mouseup', mu)
    window.addEventListener('touchmove', tm, { passive: true })
    window.addEventListener('touchend', mu)
    return () => {
      window.removeEventListener('mousemove', mm)
      window.removeEventListener('mouseup', mu)
      window.removeEventListener('touchmove', tm)
      window.removeEventListener('touchend', mu)
    }
  })

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={inline ? onOpen : undefined}
      onMouseDown={inline ? undefined : (e) => { e.preventDefault(); startDrag(e.clientX, e.clientY) }}
      onTouchStart={inline ? undefined : (e) => { if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY) }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onOpen?.() }}
      style={{
        ...(inline ? { position: 'relative', margin: '28px 0 0' } : { position: 'absolute', left: pos.x, top: pos.y }),
        zIndex: 5,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', width: '120px',
        cursor: inline ? 'pointer' : 'grab', userSelect: 'none', font: 'inherit',
      }}
    >
      <img src={DEFAULT_FOLDER_ICON} alt="" draggable={false} style={{ width: '64px', height: '64px', objectFit: 'contain', pointerEvents: 'none' }} />
      <span style={{ fontSize: '13px', fontWeight: 300, lineHeight: 1.3, textAlign: 'center', color: '#000' }}>{label}</span>
    </div>
  )
}


function AboutFolderContent({
  folder,
  activeFolderDetailId = null,
  activeFolderImageIndex = null,
  onOpenFolderRoute,
  isMobileLayout = false,
}) {
  const stage = useDesktopStage()
  const [pressArticle, setPressArticle] = useState(null)
  const exhibitionEditMode = useMemo(() => isAboutEditMode(), [])
  const [exhibitionLayouts, setExhibitionLayouts] = useExhibitionLayouts(exhibitionEditMode)

  const plainPageStyle = {
    width: '100%',
    height: '100%',
    overflowY: 'auto',
    fontFamily: ARIAL_FONT_STACK,
    fontSize: isMobileLayout ? '15px' : '13px',
    lineHeight: isMobileLayout ? 1.5 : 1.45,
    color: '#000',
    background: '#fff',
    boxSizing: 'border-box',
    padding: isMobileLayout ? '18px 16px 64px' : '14px 16px 48px',
  }
  const plainLinkStyle = {
    color: '#00e',
    textDecoration: 'underline',
  }
  const pressLinkStyle = {
    ...plainLinkStyle,
    color: '#000',
    fontSize: isMobileLayout ? '16px' : '18px',
    lineHeight: 1.25,
  }
  const filmmakingLinkStyle = {
    ...pressLinkStyle,
    display: 'inline',
  }
  const filmmakingHeadingStyle = {
    margin: '0 0 18px',
    fontSize: isMobileLayout ? '16px' : '18px',
    fontWeight: 400,
    lineHeight: 1.25,
    textTransform: 'uppercase',
  }
  const plainHeadingStyle = {
    margin: '18px 0 8px',
    fontSize: '13px',
    fontWeight: 400,
    textTransform: 'uppercase',
  }
  const pressHeadingStyle = {
    ...plainHeadingStyle,
    fontSize: isMobileLayout ? '16px' : '18px',
    lineHeight: 1.25,
  }
  const writingDesktopRef = useRef(null)
  const archiveDesktopRef = useRef(null)
  const draggedArchiveRef = useRef(null)
  // Fixed desktop positions from Nana's 1280x720 screenshot, in % of the writing area (anchor = top centre of the item).
  const WRITING_FIXED_LAYOUT = {
    'https://becoming.press/dialogues-on-corecore': { left: '54.84%', top: '0%' },
    'https://readellion.com/product/lexiconofnature/': { left: '12.81%', top: '30.59%' },
    'https://substack.com/@shelestvetrovki/p-151684169': { left: '33.55%', top: '40.79%' },
    'https://substack.com/@shelestvetrovki/note/p-194245632?utm_source=notes-share-action&r=33oaqu': { left: '72.46%', top: '45.39%' },
  }
  const writingIconLinkStyle = {
    display: 'grid',
    gap: '6px',
    color: '#000',
    textDecoration: 'none',
    position: isMobileLayout ? 'relative' : 'absolute',
    width: isMobileLayout ? 'min(100%, 210px)' : '194px',
    justifyItems: 'center',
    padding: '4px',
    userSelect: 'none',
  }
  const writingIconMediaStyle = {
    width: isMobileLayout ? '180px' : '174px',
    height: isMobileLayout ? '216px' : '208px',
    border: 'none',
    background: 'transparent',
    objectFit: 'contain',
    boxSizing: 'border-box',
  }
  const writingIconPlaceholderStyle = {
    ...writingIconMediaStyle,
    display: 'grid',
    placeItems: 'center',
    padding: '10px',
    fontSize: '12px',
    fontWeight: 300,
    lineHeight: 1.12,
    textAlign: 'center',
    textTransform: 'uppercase',
  }
  const writingIconFilenameStyle = {
    display: 'block',
    fontFamily: ARIAL_FONT_STACK,
    fontSize: isMobileLayout ? '11px' : '9.4px',
    lineHeight: 1.12,
    color: '#000',
    textAlign: 'center',
    overflowWrap: 'anywhere',
    textDecoration: 'none',
  }
  const writingLinks = useMemo(
    () => (folder.id === 'writing' ? folder.sections.flatMap((section) => section.links ?? []) : []),
    [folder.id, folder.sections]
  )
  const getArchiveImageKey = useCallback((image) => `${image.page}/${image.filename}`, [])
  const archiveColumns = 9
  const archiveRowHeight = 132
  const archiveBaseLayout = useMemo(() => OPEN_ARCHIVE_IMAGES.map((image, index) => {
    const row = Math.floor(index / archiveColumns)
    const column = index % archiveColumns
    const columnOffset = ((column + 0.5) / archiveColumns) * 100
    const xJitter = (image.seed % 47) - 23
    const yJitter = ((Math.floor(image.seed / 7) % 55) - 20)
    const width = 46 + (image.seed % 54)
    const rotation = (Math.floor(image.seed / 11) % 17) - 8

    return {
      left: `calc(${columnOffset}% + ${xJitter}px)`,
      top: `${58 + row * archiveRowHeight + yJitter}px`,
      width,
      rotation,
      zIndex: 10 + (image.seed % 40),
    }
  }), [])
  const [archiveImagePositions, setArchiveImagePositions] = useState(
    () => new Map(OPEN_ARCHIVE_IMAGES.map((image, index) => [getArchiveImageKey(image), archiveBaseLayout[index]]))
  )
  useEffect(() => {
    if (folder.id !== 'open-collective-archive') return
    setArchiveImagePositions((prev) => {
      let changed = false
      const next = new Map(prev)
      OPEN_ARCHIVE_IMAGES.forEach((image, index) => {
        const key = getArchiveImageKey(image)
        if (next.has(key)) return
        changed = true
        next.set(key, archiveBaseLayout[index])
      })
      return changed ? next : prev
    })
  }, [archiveBaseLayout, folder.id, getArchiveImageKey])
  const startArchiveImageDrag = useCallback((imageKey, e) => {
    if (isMobileLayout) return
    if (e.button !== 0) return
    e.preventDefault()
    const container = archiveDesktopRef.current
    if (!container) return
    const containerRect = container.getBoundingClientRect()
    const el = e.currentTarget
    const elRect = el.getBoundingClientRect()
    const startPx = elRect.left + elRect.width / 2 - containerRect.left
    const startPy = elRect.top + elRect.height / 2 - containerRect.top
    const startMx = e.clientX
    const startMy = e.clientY
    let moved = false
    draggedArchiveRef.current = null

    const onMove = (me) => {
      const dx = me.clientX - startMx
      const dy = me.clientY - startMy
      if (!moved && Math.abs(dx) < FOLDER_DRAG_THRESHOLD_PX && Math.abs(dy) < FOLDER_DRAG_THRESHOLD_PX) return
      moved = true
      draggedArchiveRef.current = imageKey
      setArchiveImagePositions((prev) => {
        const current = prev.get(imageKey) ?? {}
        const next = new Map(prev)
        next.set(imageKey, { ...current, left: (startPx + dx) / stage.scale, top: (startPy + dy) / stage.scale, isPx: true })
        return next
      })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }, [isMobileLayout, stage.scale])
  const getExhibitionDescription = (exhibition) => {
    const descriptionText = exhibition.description?.[0] ?? ''
    const placeText = [exhibition.venue, exhibition.location].filter(Boolean).join(', ')
    return [descriptionText, placeText].filter(Boolean).join(' ')
  }


  if (folder.id === 'research') {
    return (
      <div style={{ ...plainPageStyle, padding: 0, overflow: 'hidden' }}>
        <ResearchMap isMobileLayout={isMobileLayout} />
      </div>
    )
  }

  if (folder.id === 'local-group') {
    return (
      <div style={{ ...plainPageStyle, padding: 0, overflow: 'hidden' }}>
        <iframe
          src="/local-group-mirror.html"
          title="local group"
          style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-top-navigation-by-user-activation"
        />
      </div>
    )
  }

  if (folder.id === 'she-is-so-hot') {
    return (
      <div style={{ ...plainPageStyle, padding: isMobileLayout ? '18px 16px 64px' : '24px 24px 64px', position: 'relative' }}>
        <h1 style={{ margin: '0 0 24px', fontSize: isMobileLayout ? '16px' : '18px', fontWeight: 300, fontStyle: 'normal', lineHeight: 1.3 }}>
          she is so hot i wanna clean her room
        </h1>
        <p style={{ margin: '0 0 24px', fontSize: isMobileLayout ? '14px' : '15px', fontWeight: 300, color: '#555' }}>
          2023 – Ongoing · Tokyo, Japan
        </p>
        <div style={{ maxWidth: '720px', fontSize: isMobileLayout ? '16px' : '18px', fontWeight: 300, lineHeight: 1.5, fontStyle: 'normal' }}>
          <p style={{ margin: '0 0 20px' }}>
            This work explores intimacy within modern girlhood in the chronically online generation through internet culture, where even a messy room becomes a meme. Beneath hyper-feminine maximalism, these 3D bedroom scans excavate the inner psyche of a modern woman.
          </p>
          <p style={{ margin: 0 }}>
            she is so hot I wanna clean her room is a meme – a fragment of digital folklore that reflects the state of contemporary womanhood, where life feels too saturated with unresolved questions to attend to something as ordinary as cleaning one’s room. After evacuating from Ukraine to the perceived calm and safety of Japan, I began to observe how the psyche reveals its deepest layers through the mundane – spaces like my room. In isolation during migration, my phone became my best friend, and I noticed how my chronically online behaviors began to leak into my physical space, synchronizing with circulating internet “girlifying” phenomena – where everyone is “just a girl.” I am lost, lonely, haven’t washed my face for three days – and I am just a girl. By 3D scanning girls’ rooms globally, both offline and online, the work studies global condition of girlhood, suspended between physical isolation and chronic online presence, and can be understood as a collective digital consciousness. Walking through rendered hyper-feminine maximalist makeup products, dirty underwear, tangled charging cables, and plush toys, viewers are invited to excavate the psyche of a 21st-century woman. By scrolling through and zooming into digital landscapes of modern artifacts of girlhood — their mess — we can understand how women’s intimacy and identity become a collective consciousness inseparable from the digital world we live in. As the same consumer objects begin to repeat across different bedrooms, private space becomes collective, transforming intimacy into something performed, archived, circulated, and memefied within the conditions of the attention economy while questioning how agency can be negotiated within identities shaped through constant online visibility.
          </p>
        </div>
        <DraggableFolderIcon
          label="global collective bedrooms archive"
          onOpen={() => onOpenFolderRoute?.('open-collective-archive')}
          initial={{ x: 780, y: 70 }}
          inline={isMobileLayout}
        />
      </div>
    )
  }

  if (folder.id === 'diary') {
    return <DiaryTumblrFeed plainPageStyle={plainPageStyle} />
  }

  if (folder.id === 'submit-room') {
    return (
      <div
        style={plainPageStyle}
      >
        <h1 style={{ margin: '0 0 16px', fontSize: '16px', fontWeight: 400 }}>{folder.title}</h1>
        <TallyEmbed />
      </div>
    )
  }

  if (folder.id === 'open-collective-archive') {
    return (
      <div style={{ ...plainPageStyle, overflow: 'hidden', padding: 0, background: '#fff' }}>
        <ArchiveMapFolder isMobileLayout={isMobileLayout} />
      </div>
    )
  }

  // ─── Shared nav label helper ────────────────────────────────────────────────
  const projectNavLabel = (project) => {
    const venue = project.venue ?? ''
    const title = project.title ?? ''
    if (venue && title) return `${venue} — ${title}`
    return title || venue
  }

  // ─── Shared sidebar nav style ────────────────────────────────────────────────
  const sharedNavBtnStyle = {
    display: isMobileLayout ? 'inline-flex' : 'block',
    width: isMobileLayout ? 'auto' : '100%',
    border: 'none',
    background: 'transparent',
    padding: isMobileLayout ? '0 14px 0 0' : '0 0 8px',
    font: 'inherit',
    fontSize: '13px',
    lineHeight: isMobileLayout ? '20px' : 1.4,
    height: isMobileLayout ? '20px' : undefined,
    color: '#000',
    textAlign: 'left',
    whiteSpace: isMobileLayout ? 'nowrap' : 'normal',
    overflowWrap: 'break-word',
    fontStyle: 'normal',
    flex: isMobileLayout ? '0 0 auto' : undefined,
    cursor: 'pointer',
  }

  // ─── Shared shell/layout style ───────────────────────────────────────────────
  const sharedShellStyle = {
    ...plainPageStyle,
    display: 'grid',
    gridTemplateColumns: isMobileLayout ? '1fr' : '240px minmax(0, 1fr)',
    gap: isMobileLayout ? '0' : '40px',
    alignItems: 'start',
    padding: isMobileLayout ? '20px 16px 70px' : '40px 32px 64px',
    fontSize: isMobileLayout ? '15px' : '16px',
    lineHeight: 1.45,
  }

  // ─── Shared project detail renderer ─────────────────────────────────────────
  const renderProjectDetail = (project, onCloseFn) => {
    const images = EXHIBITION_IMAGES_BY_FOLDER.get(project.imageFolder) ?? []
    const videos = EXHIBITION_VIDEOS_BY_FOLDER.get(project.videoFolder ?? project.imageFolder) ?? []
    const activeLightboxImage = activeFolderImageIndex != null && images.length > 0
      ? images[activeFolderImageIndex % images.length]
      : null
    const openLightbox = (idx) => onOpenFolderRoute?.(folder.id, project.id, idx)
    const showNextLightboxImage = () => {
      if (images.length === 0) return
      onOpenFolderRoute?.(folder.id, project.id, ((activeFolderImageIndex ?? 0) + 1) % images.length)
    }
    const venueLocation = [project.venue, project.location].filter(Boolean).join(', ')
    const dateStr = project.dates ?? project.year ?? ''

    return (
      <main style={{ minWidth: 0, padding: '0 0 80px' }}>
        {/* Title block */}
        {/* One vertical rhythm: every block is separated by the same 18px step; title+venue form a tight pair. */}
        <div style={{ margin: '18px 0 18px' }}>
          <h1 style={{ margin: '0 0 4px', fontSize: isMobileLayout ? '20px' : '22px', fontWeight: 400, lineHeight: 1.3, fontStyle: 'italic' }}>
            {project.title}{dateStr ? `, ${dateStr}` : ''}
          </h1>
          {venueLocation && (
            <p style={{ margin: 0, fontSize: isMobileLayout ? '15px' : '16px', fontWeight: 300, lineHeight: 1.5, fontStyle: 'normal' }}>
              {venueLocation}
            </p>
          )}
          {project.curatedBy && (
            <p style={{ margin: 0, fontSize: isMobileLayout ? '15px' : '16px', fontWeight: 300, lineHeight: 1.5, fontStyle: 'normal' }}>
              Curated by {project.curatedBy}
            </p>
          )}
        </div>

        {/* Description */}
        {project.description?.length > 0 && (
          <div style={{ margin: '0 0 18px' }}>
            {project.description.map((paragraph, pi) => (
              <p key={pi} style={{ margin: pi === 0 ? 0 : '18px 0 0', fontSize: isMobileLayout ? '16px' : '18px', lineHeight: 1.5, fontStyle: 'normal' }}>
                {paragraph}
              </p>
            ))}
          </div>
        )}

        {/* Images */}
        {images.length > 0 && (
          <div style={{ margin: '18px 0' }}>
            <button type="button" onClick={() => openLightbox(0)}
              style={{ border: 'none', background: 'transparent', padding: '0 0 10px', cursor: 'pointer', fontSize: isMobileLayout ? '16px' : '18px', textDecoration: 'underline', color: 'inherit', fontFamily: 'inherit', fontStyle: 'normal', display: 'block' }}>
              {`Installation Images (${images.length}) →`}
            </button>
            <button type="button" onClick={() => openLightbox(0)}
              style={{ border: 'none', background: 'transparent', padding: 0, display: 'block', width: '100%', lineHeight: 0, cursor: 'pointer' }}>
              <img src={images[0].src} alt="" loading="lazy" decoding="async"
                style={{ display: 'block', width: '100%', height: 'auto', objectFit: 'cover' }} />
            </button>
            {project.caption && (
              <p style={{ margin: '10px 0 0', fontSize: '14px', color: '#555', lineHeight: 1.4, fontStyle: 'normal' }}>
                {project.caption}
              </p>
            )}
          </div>
        )}

        {/* Links */}
        {project.links?.length > 0 && (
          <div style={{ marginBottom: '36px' }}>
            {project.links.map((link) => (
              <React.Fragment key={link.url}>
                <a href={link.url} target="_blank" rel="noopener noreferrer"
                  style={{ fontSize: '18px', color: 'inherit', textDecoration: 'underline', fontStyle: 'normal', display: 'inline-block', marginBottom: '8px' }}>
                  {link.label} ↓
                </a>
                <br />
              </React.Fragment>
            ))}
          </div>
        )}

        {/* Videos */}
        {videos.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {videos.map((video) => (
              <figure key={video.src} style={{ margin: 0, width: '100%' }}>
                <video src={video.src} controls preload="metadata"
                  style={{ display: 'block', width: '100%', maxHeight: isMobileLayout ? '52vh' : `${stage.height * 0.58}px`, background: '#000' }} />
                <figcaption style={{ marginTop: '7px', fontSize: '13px', lineHeight: 1.25, fontStyle: 'normal' }}>
                  {video.title}
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        {activeLightboxImage && createPortal(
          <ExhibitionLightbox image={activeLightboxImage} onNext={showNextLightboxImage} onClose={() => onCloseFn()} />,
          document.body,
        )}
      </main>
    )
  }

  // ─── CURATION ────────────────────────────────────────────────────────────────
  if (folder.id === 'filmmaking') {
    const isOverview = activeFolderDetailId === 'overview' || !activeFolderDetailId
    const selectedProject = !isOverview
      ? CURATION_PROJECTS.find((p) => p.id === activeFolderDetailId) ?? null
      : null

    const renderNav = () => (
      <nav aria-label="Curation" style={{
        position: isMobileLayout ? 'relative' : 'sticky',
        top: 0,
        alignSelf: 'start',
        maxHeight: isMobileLayout ? 'none' : `${stage.height - 44}px`,
        overflowX: isMobileLayout ? 'auto' : 'hidden',
        overflowY: isMobileLayout ? 'hidden' : 'auto',
        padding: isMobileLayout ? '0' : '0 0 18px',
        display: isMobileLayout ? 'flex' : 'block',
        scrollbarWidth: isMobileLayout ? 'none' : undefined,
      }}>
        <button type="button" onClick={() => onOpenFolderRoute?.(folder.id, 'overview')}
          style={{ ...sharedNavBtnStyle, margin: '0 0 14px', fontWeight: isOverview ? 400 : 300, textDecoration: isOverview ? 'none' : 'underline' }}>
          overview
        </button>
        {CURATION_PROJECTS.map((project) => {
          const isActive = selectedProject?.id === project.id
          return (
            <button key={project.id} type="button" onClick={() => onOpenFolderRoute?.(folder.id, project.id)}
              style={{ ...sharedNavBtnStyle, fontWeight: isActive ? 400 : 300, textDecoration: isActive ? 'none' : 'underline' }}>
              {projectNavLabel(project)}
            </button>
          )
        })}
      </nav>
    )

    if (selectedProject) {
      return (
        <div style={sharedShellStyle}>
          {renderNav()}
          {renderProjectDetail(selectedProject, () => onOpenFolderRoute?.(folder.id, selectedProject.id))}
        </div>
      )
    }

    // Overview
    return (
      <div style={sharedShellStyle}>
        {renderNav()}
        <main style={{ minWidth: 0, padding: '0 0 80px' }}>
          {CURATION_PROJECTS.map((project) => {
            const images = EXHIBITION_IMAGES_BY_FOLDER.get(project.imageFolder) ?? []
            const venueLocation = [project.venue, project.location].filter(Boolean).join(', ')
            const previewImage = images[0] ?? null
            return (
              <section key={project.id} style={{ margin: '18px 0 36px' }}>
                <h2 style={{ margin: '0 0 4px', fontSize: isMobileLayout ? '20px' : '22px', fontWeight: 400, fontStyle: 'italic', lineHeight: 1.3 }}>
                  {project.title}
                </h2>
                <p style={{ margin: '0 0 18px', fontSize: isMobileLayout ? '15px' : '16px', fontStyle: 'normal', fontWeight: 300, lineHeight: 1.5 }}>{venueLocation}</p>
                {previewImage && (
                  <button type="button" onClick={() => onOpenFolderRoute?.(folder.id, project.id)}
                    style={{ border: 'none', background: 'transparent', padding: 0, display: 'block', margin: '0 0 18px', cursor: 'pointer' }}>
                    <img src={previewImage.src} alt="" loading="lazy" decoding="async"
                      style={{ display: 'block', width: 'min(100%, 800px)', height: 'auto', objectFit: 'contain' }} />
                  </button>
                )}
                <button type="button" onClick={() => onOpenFolderRoute?.(folder.id, project.id)}
                  style={{ border: 'none', background: 'transparent', padding: 0, font: 'inherit', color: '#000', textDecoration: 'underline', fontStyle: 'normal', cursor: 'pointer' }}>
                  {images.length > 0 ? `Installation Images (${images.length}) →` : 'more info →'}
                </button>
              </section>
            )
          })}
        </main>
      </div>
    )
  }

  // ─── EXHIBITIONS ─────────────────────────────────────────────────────────────
  if (folder.id === 'exhibitions') {
    const isExhibitionOverview = activeFolderDetailId === 'overview' || !activeFolderDetailId
    const selectedExhibition = !isExhibitionOverview
      ? EXHIBITIONS.find((e) => e.id === activeFolderDetailId) ?? null
      : null

    // Nav button style: no truncation, wraps naturally
    const exhibitionNavBtnStyle = {
      display: isMobileLayout ? 'inline-flex' : 'block',
      width: isMobileLayout ? 'auto' : '100%',
      border: 'none',
      background: 'transparent',
      padding: isMobileLayout ? '0 14px 0 0' : '0 0 8px',
      font: 'inherit',
      fontSize: '13px',
      lineHeight: isMobileLayout ? '20px' : 1.4,
      height: isMobileLayout ? '20px' : undefined,
      color: '#000',
      textAlign: 'left',
      whiteSpace: isMobileLayout ? 'nowrap' : 'normal',
      overflowWrap: 'break-word',
      fontStyle: 'normal',
      flex: isMobileLayout ? '0 0 auto' : undefined,
      cursor: 'pointer',
    }
    const exhibitionShellStyle = {
      ...plainPageStyle,
      display: 'grid',
      gridTemplateColumns: isMobileLayout ? '1fr' : '220px minmax(0, 1fr)',
      gap: isMobileLayout ? '0' : '30px',
      alignItems: 'start',
      padding: isMobileLayout ? '20px 16px 70px' : '40px 32px 64px',
      fontSize: isMobileLayout ? '15px' : '16px',
      lineHeight: 1.45,
    }
    const renderExhibitionNav = () => (
      <nav aria-label="Selected Exhibitions" style={{
        position: isMobileLayout ? 'static' : 'sticky',
        top: 0,
        alignSelf: 'start',
        maxHeight: isMobileLayout ? 'none' : `${stage.height - 44}px`,
        overflowX: isMobileLayout ? 'auto' : 'hidden',
        overflowY: isMobileLayout ? 'hidden' : 'auto',
        padding: isMobileLayout ? '0 0 2px' : '0 0 18px',
        display: isMobileLayout ? 'flex' : 'block',
        flexWrap: 'nowrap',
        minHeight: isMobileLayout ? '20px' : undefined,
        gap: isMobileLayout ? '0' : undefined,
        scrollbarWidth: isMobileLayout ? 'none' : undefined,
        WebkitOverflowScrolling: 'touch',
      }}>
        <button type="button" onClick={() => onOpenFolderRoute?.(folder.id, 'overview')}
          style={{ ...exhibitionNavBtnStyle, margin: isMobileLayout ? 0 : '0 0 14px', fontWeight: isExhibitionOverview ? 400 : 300, textDecoration: isExhibitionOverview ? 'none' : 'underline' }}>
          overview
        </button>
        {EXHIBITIONS.map((exhibition) => {
          const isActive = selectedExhibition?.id === exhibition.id
          return (
            <button key={exhibition.id} type="button" onClick={() => onOpenFolderRoute?.(folder.id, exhibition.id)}
              style={{ ...exhibitionNavBtnStyle, fontWeight: isActive ? 400 : 300, textDecoration: isActive ? 'none' : 'underline' }}>
              {projectNavLabel(exhibition)}
            </button>
          )
        })}
      </nav>
    )

    if (selectedExhibition) {
      const images = EXHIBITION_IMAGES_BY_FOLDER.get(selectedExhibition.imageFolder) ?? []
      const videos = EXHIBITION_VIDEOS_BY_FOLDER.get(selectedExhibition.videoFolder ?? selectedExhibition.imageFolder) ?? []
      const openLightbox = (imageIndex) => onOpenFolderRoute?.(folder.id, selectedExhibition.id, imageIndex)
      const activeLightboxImage = activeFolderImageIndex != null && images.length > 0
        ? images[activeFolderImageIndex % images.length]
        : null
      const showNextLightboxImage = () => {
        if (images.length === 0) return
        onOpenFolderRoute?.(folder.id, selectedExhibition.id, ((activeFolderImageIndex ?? 0) + 1) % images.length)
      }
      const venueLocation = [selectedExhibition.venue, selectedExhibition.location].filter(Boolean).join(', ')

      return (
        <div style={exhibitionShellStyle}>
          {renderExhibitionNav()}
          <ExhibitionLayoutMain disabled={isMobileLayout} pages={exhibitionLayouts} setPages={setExhibitionLayouts} editable={exhibitionEditMode} key={selectedExhibition.id} pageId={selectedExhibition.id} style={{ minWidth: 0, padding: '0 0 80px' }}>
            {/* Title block */}
            {/* One vertical rhythm: 18px between every block; title+venue are a tight pair. */}
            <div style={{ margin: '18px 0 18px' }}>
              <h1 style={{ margin: '0 0 4px', fontSize: isMobileLayout ? '20px' : '22px', fontWeight: 400, lineHeight: 1.3, fontStyle: 'italic' }}>
                {selectedExhibition.title}{(selectedExhibition.dates ?? selectedExhibition.year) ? `, ${selectedExhibition.dates ?? selectedExhibition.year}` : ''}
              </h1>
              {venueLocation && (
                <p style={{ margin: 0, fontSize: isMobileLayout ? '15px' : '16px', fontWeight: 300, lineHeight: 1.5, fontStyle: 'normal' }}>
                  {venueLocation}
                </p>
              )}
            </div>

            {/* Description */}
            {selectedExhibition.description?.length > 0 && (
              <div style={{ margin: '0 0 18px' }}>
                {selectedExhibition.description.map((paragraph, pi) => (
                  <p key={paragraph} style={{ margin: pi === 0 ? 0 : '18px 0 0', fontSize: isMobileLayout ? '16px' : '18px', lineHeight: 1.5, fontStyle: 'normal' }}>
                    {paragraph}
                  </p>
                ))}
              </div>
            )}

            {/* Images section */}
            {images.length > 0 && (
              <div style={{ margin: '18px 0' }}>
                <button type="button" onClick={() => openLightbox(0)} data-ex-href={`#${FOLDER_HASH_PREFIX}${folder.id}/${selectedExhibition.id}/${FOLDER_LIGHTBOX_HASH_SEGMENT}/0`}
                  style={{ border: 'none', background: 'transparent', padding: '0 0 10px', cursor: 'pointer', fontSize: isMobileLayout ? '16px' : '18px', textDecoration: 'underline', color: 'inherit', fontFamily: 'inherit', fontStyle: 'normal', display: 'block' }}>
                  {`Installation Images (${images.length}) →`}
                </button>
                <button type="button" onClick={() => openLightbox(0)} data-ex-href={`#${FOLDER_HASH_PREFIX}${folder.id}/${selectedExhibition.id}/${FOLDER_LIGHTBOX_HASH_SEGMENT}/0`}
                  style={{ border: 'none', background: 'transparent', padding: 0, display: 'block', width: '100%', lineHeight: 0, cursor: 'pointer' }}>
                  <img src={images[0].src} alt="" loading="lazy" decoding="async"
                    style={{ display: 'block', width: '100%', height: 'auto', objectFit: 'cover' }} />
                </button>
                {selectedExhibition.caption && (
                  <p style={{ margin: '10px 0 0', fontSize: '14px', color: '#555', lineHeight: 1.4, fontStyle: 'normal' }}>
                    {selectedExhibition.caption}
                  </p>
                )}
              </div>
            )}

            {/* Links */}
            {selectedExhibition.links?.length > 0 && (
              <div style={{ marginBottom: '36px' }}>
                {selectedExhibition.links.map((link) => (
                  <React.Fragment key={link.url}>
                    <a href={link.url} target="_blank" rel="noopener noreferrer"
                      style={{ fontSize: '18px', color: 'inherit', textDecoration: 'underline', fontStyle: 'normal', display: 'inline-block', marginBottom: '8px' }}>
                      {link.label} ↓
                    </a>
                    <br />
                  </React.Fragment>
                ))}
              </div>
            )}

            {/* Videos */}
            {videos.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {videos.map((video) => (
                  <figure key={video.src} style={{ margin: 0, width: '100%' }}>
                    <video src={video.src} controls preload="metadata"
                      style={{ display: 'block', width: '100%', maxHeight: isMobileLayout ? '52vh' : `${stage.height * 0.58}px`, background: '#000' }} />
                    <figcaption style={{ marginTop: '7px', fontSize: '13px', lineHeight: 1.25, fontStyle: 'normal' }}>
                      {video.title}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </ExhibitionLayoutMain>

          {activeLightboxImage && createPortal(
            <ExhibitionLightbox image={activeLightboxImage} onNext={showNextLightboxImage} onClose={() => onOpenFolderRoute?.(folder.id, selectedExhibition.id)} />,
            document.body,
          )}
        </div>
      )
    }

    // Overview
    return (
      <div style={exhibitionShellStyle}>
        {renderExhibitionNav()}
        <ExhibitionLayoutMain disabled={isMobileLayout} pages={exhibitionLayouts} setPages={setExhibitionLayouts} editable={exhibitionEditMode} key="overview" pageId="overview" style={{ minWidth: 0, textAlign: 'center' }}>
          {EXHIBITIONS.map((exhibition, exhibitionIndex) => {
            const images = EXHIBITION_IMAGES_BY_FOLDER.get(exhibition.imageFolder) ?? []
            const videos = EXHIBITION_VIDEOS_BY_FOLDER.get(exhibition.videoFolder ?? exhibition.imageFolder) ?? []
            const previewImage = images[0] ?? null

            return (
              <section key={exhibition.id} style={{ margin: exhibitionIndex === 0 ? '18px 0 0' : '36px 0 0' }}>
                {exhibitionIndex > 0 && (
                  <div aria-hidden="true" style={{ margin: '0 0 36px', lineHeight: 1 }}>
                    ⋆ ˚｡⋆୨୧˚ ✿ ˚୨୧⋆｡˚ ⋆
                  </div>
                )}
                <h2 style={{ margin: '0 0 4px', fontSize: isMobileLayout ? '20px' : '22px', fontStyle: 'italic', fontWeight: 400, lineHeight: 1.3 }}>
                  {exhibition.title}{(exhibition.dates ?? exhibition.year) ? `, ${exhibition.dates ?? exhibition.year}` : ''}
                </h2>
                <p style={{ margin: '0 0 18px', fontSize: isMobileLayout ? '15px' : '16px', fontStyle: 'normal', fontWeight: 300, lineHeight: 1.5 }}>
                  {[exhibition.venue, exhibition.location].filter(Boolean).join(', ')}
                </p>

                {previewImage && (
                  <button type="button" onClick={() => onOpenFolderRoute?.(folder.id, exhibition.id)} data-ex-href={`#${FOLDER_HASH_PREFIX}${folder.id}/${exhibition.id}`}
                    style={{ border: 'none', background: 'transparent', padding: 0, display: 'block', margin: '0 auto 18px', textAlign: 'center' }}>
                    <figure style={{ margin: 0 }}>
                      <img src={previewImage.src} alt={previewImage.alt} loading="lazy" decoding="async"
                        style={{ display: 'block', width: 'min(100%, 800px)', height: 'auto', margin: '0 auto', objectFit: 'contain' }} />
                    </figure>
                  </button>
                )}
                {!previewImage && videos.length > 0 && (
                  <button type="button" onClick={() => onOpenFolderRoute?.(folder.id, exhibition.id)} data-ex-href={`#${FOLDER_HASH_PREFIX}${folder.id}/${exhibition.id}`}
                    style={{ border: '1px solid #111', background: '#fff', padding: '12px 18px', margin: '0 auto 18px', display: 'inline-block', font: 'inherit', fontSize: '13px', color: '#000' }}>
                    video documentation
                  </button>
                )}
                <div>
                  <button type="button" onClick={() => onOpenFolderRoute?.(folder.id, exhibition.id)} data-ex-href={`#${FOLDER_HASH_PREFIX}${folder.id}/${exhibition.id}`}
                    style={{ border: 'none', background: 'transparent', padding: 0, font: 'inherit', color: '#000', textDecoration: 'underline', fontStyle: 'normal' }}>
                    more photos / more info
                  </button>
                  {exhibition.links?.slice(0, 2).map((link) => (
                    <React.Fragment key={link.url}>
                      <br />
                      <a href={link.url} target="_blank" rel="noopener noreferrer" className="about-folder-link" style={plainLinkStyle}>
                        {link.label}
                      </a>
                    </React.Fragment>
                  ))}
                </div>
              </section>
            )
          })}
        </ExhibitionLayoutMain>
      </div>
    )
  }

  return (
    <div style={plainPageStyle}>
      {folder.id !== 'press' && folder.id !== 'writing' && folder.id !== 'filmmaking' && (
        <h1 style={{ margin: '0 0 12px', fontSize: '16px', fontWeight: 400 }}>{folder.title}</h1>
      )}
      {folder.bio && (
        <p style={{ margin: '0 0 18px' }}>
          {folder.bio.name}
          <br />
          {folder.bio.born}
          <br />
          {folder.bio.lives}
        </p>
      )}

      {folder.id === 'writing' && (
        <div
          ref={writingDesktopRef}
          style={{
            position: 'relative',
            minHeight: isMobileLayout ? '440px' : '620px',
            width: '100%',
            display: isMobileLayout ? 'grid' : 'block',
            gridTemplateColumns: isMobileLayout ? 'repeat(auto-fit, minmax(160px, 1fr))' : undefined,
            gap: isMobileLayout ? '28px 16px' : undefined,
            justifyItems: isMobileLayout ? 'center' : undefined,
          }}
        >
          {writingLinks.map((link, index) => {
            const pos = WRITING_FIXED_LAYOUT[link.url] ?? { left: `${10 + index * 20}%`, top: '75%' }
            return (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="about-folder-link"
                style={{
                  ...writingIconLinkStyle,
                  left: isMobileLayout ? undefined : pos.left,
                  top: isMobileLayout ? undefined : pos.top,
                  transform: isMobileLayout ? 'none' : 'translate(-50%, 0)',
                }}
                title={link.label}
              >
                <img src={link.image} alt={link.label} draggable={false} style={writingIconMediaStyle} />
                <span style={writingIconFilenameStyle}>{link.iconLabel}</span>
              </a>
            )
          })}
        </div>
      )}

      {pressArticle && (
        <PressArticleWindow
          url={pressArticle.url}
          label={pressArticle.label}
          onClose={() => setPressArticle(null)}
          isMobileLayout={isMobileLayout}
        />
      )}

      {folder.id !== 'writing' && folder.sections.map((section) => {
        const isFilmmaking = folder.id === 'filmmaking'
        return (
          <section key={section.heading} style={{ margin: isFilmmaking ? '0 0 86px' : '0 0 20px' }}>
            <h2 style={isFilmmaking ? filmmakingHeadingStyle : folder.id === 'press' ? pressHeadingStyle : plainHeadingStyle}>{section.heading}</h2>
            {section.entries && (
              <ul style={{ margin: 0, paddingLeft: '22px' }}>
                {section.entries.map((entry, i) => (
                  // eslint-disable-next-line react/no-array-index-key
                  <li key={i} style={{ marginBottom: isFilmmaking ? '12px' : '6px', fontSize: isFilmmaking ? '18px' : undefined, lineHeight: isFilmmaking ? 1.25 : undefined }}>
                    {entry.year ? `${entry.year} - ` : ''}
                    {entry.url ? (
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`about-folder-link${isFilmmaking ? ' press-folder-link' : ''}`}
                        style={isFilmmaking ? filmmakingLinkStyle : plainLinkStyle}
                      >
                        {entry.item}
                      </a>
                    ) : entry.item}
                  </li>
                ))}
              </ul>
            )}
            {section.links && (
              <ul style={{ margin: 0, paddingLeft: '22px' }}>
                {section.links.map((link) => (
                  <li key={link.url} style={{ marginBottom: '6px' }}>
                    {folder.id === 'press' ? (
                      <button
                        type="button"
                        onClick={() => setPressArticle(link)}
                        className="about-folder-link press-folder-link"
                        style={{ ...pressLinkStyle, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', display: 'inline' }}
                      >
                        {link.label}
                      </button>
                    ) : (
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="about-folder-link"
                        style={plainLinkStyle}
                      >
                        {link.label}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function PressArticleWindow({ url, label, onClose, isMobileLayout = false }) {
  const [iframeBlocked, setIframeBlocked] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragOffset = useRef({ x: 0, y: 0 })
  const stage = useDesktopStage()
  const viewportWidth = stage.width
  const viewportHeight = stage.height
  const MOBILE_TOP = 118 // below the fake browser chrome (tabs + address bar)
  const winW = isMobileLayout ? viewportWidth - 16 : Math.min(viewportWidth - 80, 900)
  const winH = isMobileLayout ? Math.max(260, viewportHeight - MOBILE_TOP - 40 - 34) : Math.min(viewportHeight - 100, 680)
  const [pos, setPos] = useState({
    x: Math.max(8, (viewportWidth - winW) / 2),
    y: isMobileLayout ? MOBILE_TOP : Math.max(40, (viewportHeight - winH) / 2 - 20),
  })
  const posRef = useRef(pos)
  posRef.current = pos

  const startDrag = useCallback((e) => {
    if (e.button !== undefined && e.button !== 0) return
    e.preventDefault()
    const clientX = (e.touches ? e.touches[0].clientX : e.clientX) / stage.scale
    const clientY = (e.touches ? e.touches[0].clientY : e.clientY) / stage.scale
    dragOffset.current = { x: clientX - posRef.current.x, y: clientY - posRef.current.y }
    setDragging(true)
    const onMove = (ev) => {
      const cx = (ev.touches ? ev.touches[0].clientX : ev.clientX) / stage.scale
      const cy = (ev.touches ? ev.touches[0].clientY : ev.clientY) / stage.scale
      const next = { x: cx - dragOffset.current.x, y: cy - dragOffset.current.y }
      posRef.current = next
      setPos(next)
    }
    const onUp = () => {
      setDragging(false)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onUp)
  }, [stage.scale])

  // Extract a readable publication name from the label
  const pubName = label.split(':')[0].trim()

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', inset: 0, zIndex: 200,
          background: 'rgba(0,0,0,0.38)',
          backdropFilter: 'blur(3px)',
          WebkitBackdropFilter: 'blur(3px)',
        }}
      />
      {/* Window */}
      <div
        style={{
          position: 'fixed',
          left: pos.x,
          top: pos.y,
          width: winW,
          zIndex: 201,
          borderRadius: '8px',
          overflow: 'hidden',
          boxShadow: '0 8px 32px rgba(0,0,0,0.32)',
          fontFamily: MAC_LIGHT_FONT_STACK,
          cursor: dragging ? 'grabbing' : 'default',
          userSelect: 'none',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title bar */}
        <div
          onMouseDown={isMobileLayout ? undefined : startDrag}
          onTouchStart={isMobileLayout ? undefined : startDrag}
          style={{
            background: 'linear-gradient(180deg,#e8e8e8 0%,#d0d0d0 100%)',
            padding: isMobileLayout ? '6px 10px' : '5px 8px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            borderBottom: '1px solid #b0b0b0',
            cursor: isMobileLayout ? 'default' : 'grab',
            touchAction: 'none',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            aria-label="Close press window"
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onClose() }}
            style={{ width: isMobileLayout ? '28px' : '10px', height: isMobileLayout ? '28px' : '10px', borderRadius: '50%', border: 'none', background: 'transparent', display: 'grid', placeItems: 'center', flexShrink: 0, padding: 0, appearance: 'none', WebkitAppearance: 'none', cursor: 'pointer' }}
          >
            <span style={{ width: isMobileLayout ? '14px' : '10px', height: isMobileLayout ? '14px' : '10px', borderRadius: '50%', background: '#ff5f57', border: '0.5px solid #e0443e', display: 'block' }} />
          </button>
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#febc2e', border: '0.5px solid #d4a017', display: 'inline-block', flexShrink: 0 }} />
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#28c840', border: '0.5px solid #1aab29', display: 'inline-block', flexShrink: 0 }} />
          <span style={{ flex: 1, textAlign: 'center', fontSize: isMobileLayout ? '13px' : '11px', fontWeight: 400, color: '#333', marginRight: isMobileLayout ? 0 : '30px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pubName}</span>
          {isMobileLayout && (
            <button
              type="button"
              onTouchStart={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); onClose() }}
              style={{ border: '1px solid #333', background: '#fff', borderRadius: '999px', padding: '4px 12px', fontFamily: 'inherit', fontSize: '12px', fontWeight: 300, cursor: 'pointer', flexShrink: 0 }}
            >
              close ×
            </button>
          )}
        </div>
        {/* Body */}
        <div style={{ height: winH, background: '#fff', position: 'relative' }}>
          {!iframeBlocked ? (
            <iframe
              src={url}
              title={label}
              onError={() => setIframeBlocked(true)}
              onLoad={(e) => {
                try {
                  // If we can't access contentDocument it's cross-origin blocked — check for blank
                  const doc = e.target.contentDocument
                  if (doc && doc.body && doc.body.innerHTML === '') setIframeBlocked(true)
                } catch {
                  // cross-origin — iframe loaded but we can't inspect, that's fine (it may still render)
                }
              }}
              style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            />
          ) : null}
          {iframeBlocked && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: '18px',
              padding: '32px', boxSizing: 'border-box', background: '#f5f5f5', textAlign: 'center',
            }}>
              <div style={{ fontSize: '13px', color: '#555', fontWeight: 300, lineHeight: 1.5, maxWidth: '340px' }}>
                <div style={{ fontSize: '15px', color: '#111', fontWeight: 400, marginBottom: '8px' }}>{pubName}</div>
                <div style={{ marginBottom: '18px', color: '#333' }}>{label.includes(':') ? label.split(':').slice(1).join(':').trim() : label}</div>
                This article cannot be embedded due to the publisher's security settings.
              </div>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#000', textDecoration: 'underline', fontSize: '13px', fontWeight: 400 }}
              >
                Open original article →
              </a>
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function ProjectPreviewWindow({ onClose, onPreviewStarted, isTouch = false, isMobileLayout = false }) {
  const videoRef = useRef(null)
  const [animateIn, setAnimateIn] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1440
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 900
  const [windowPos, setWindowPos] = useState(() => ({
    x: isMobileLayout ? 8 : viewportWidth / 2 - 492,
    y: isMobileLayout ? 72 : PREVIEW_WINDOW_TOP,
  }))
  const windowPosRef = useRef(windowPos)
  windowPosRef.current = windowPos

  const startDrag = useCallback((event) => {
    if (isTouch) return
    if (event.button !== 0) return
    event.preventDefault()
    const startMx = event.clientX
    const startMy = event.clientY
    const startPx = windowPosRef.current.x
    const startPy = windowPosRef.current.y
    const onMove = (moveEvent) => {
      setWindowPos({
        x: startPx + moveEvent.clientX - startMx,
        y: startPy + moveEvent.clientY - startMy,
      })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }, [isTouch])

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => setAnimateIn(true))
    onPreviewStarted?.()
    const video = videoRef.current
    if (video) {
      video.muted = false
      video.defaultMuted = false
      video.volume = 0.5
      video.loop = true
      video.currentTime = 0
      video.play().catch(() => {})
    }

    return () => window.cancelAnimationFrame(frameId)
  }, [onPreviewStarted])

  const handleToggleMute = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    const nextMuted = !isMuted
    video.muted = nextMuted
    if (!nextMuted) video.volume = 0.5
    setIsMuted(nextMuted)
  }, [isMuted])

  return (
    <div
      style={{
        position: 'fixed',
        left: windowPos.x,
        top: windowPos.y,
        transform: animateIn ? 'scale(1)' : 'scale(0.94)',
        transformOrigin: 'top left',
        width: isMobileLayout ? `${Math.max(280, viewportWidth - 16)}px` : `${Math.min(viewportWidth * 0.768, 984)}px`,
        aspectRatio: '16 / 10',
        maxHeight: isMobileLayout ? `${Math.max(220, viewportHeight - 108)}px` : `${viewportHeight * 0.864}px`,
        borderRadius: isMobileLayout ? '16px' : '28px',
        overflow: 'hidden',
        background: 'linear-gradient(180deg, #f5f5f5 0%, #dddddd 100%)',
        border: '1px solid rgba(0,0,0,0.08)',
        boxShadow: '0 36px 100px rgba(0,0,0,0.28), 0 12px 40px rgba(0,0,0,0.16)',
        opacity: animateIn ? 1 : 0,
        transition: 'transform 360ms ease, opacity 360ms ease',
        zIndex: 45,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: isMobileLayout ? '10px 12px' : '12px 16px',
          borderBottom: '1px solid rgba(0,0,0,0.08)',
          background: 'linear-gradient(180deg, #efefef 0%, #dbdbdb 100%)',
          userSelect: 'none',
          cursor: 'inherit',
        }}
        onMouseDown={startDrag}
      >
        <button
          type="button"
          aria-label="Close preview"
          onClick={(event) => {
            event.stopPropagation()
            onClose()
          }}
          onMouseDown={(event) => event.stopPropagation()}
          style={{
            width: '12px',
            height: '12px',
            borderRadius: '999px',
            background: '#ff5f57',
            border: '1px solid #df4d43',
            padding: 0,
          }}
        />
        <span style={{ width: '12px', height: '12px', borderRadius: '999px', background: '#febc2e', border: '1px solid #d6a024' }} />
        <span style={{ width: '12px', height: '12px', borderRadius: '999px', background: '#28c840', border: '1px solid #1ea933' }} />
        <span style={{ flex: 1, textAlign: 'center', marginRight: '76px', fontFamily: MAC_LIGHT_FONT_STACK, fontSize: '12px', color: '#555' }}>
          {PREVIEW_FILENAME}
        </span>
      </div>

      <div
        style={{
          position: 'relative',
          width: '100%',
          height: 'calc(100% - 49px)',
          background: '#050505',
        }}
      >
        <video
          ref={videoRef}
          src={HOME_PREVIEW_VIDEO}
          autoPlay
          muted
          playsInline
          loop
          preload="auto"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />

        <button
          type="button"
          onClick={handleToggleMute}
          style={{
            position: 'absolute',
            right: '18px',
            bottom: '18px',
            border: '1px solid rgba(255,255,255,0.22)',
            borderRadius: '999px',
            background: 'rgba(15,15,15,0.45)',
            backdropFilter: 'blur(8px)',
            color: 'rgba(255,255,255,0.92)',
            padding: isMobileLayout ? '8px 12px' : '9px 14px',
            fontFamily: ARIAL_FONT_STACK,
            fontSize: '12px',
            fontWeight: 400,
            letterSpacing: '0.02em',
          }}
        >
          {isMuted ? 'unmute' : 'mute'}
        </button>

      </div>
    </div>
  )
}

function PreviewLauncher({ onOpen, isTouch = false, isMobileLayout = false }) {
  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1440
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 900
  const [iconPos, setIconPos] = useState(() => ({
    x: isMobileLayout ? viewportWidth / 2 - 60 : viewportWidth / 2 - 220,
    y: isMobileLayout ? Math.min(viewportHeight * 0.54, viewportHeight - 148) : viewportHeight / 2 - 10,
  }))
  const iconPosRef = useRef(iconPos)
  iconPosRef.current = iconPos

  const startDrag = useCallback((event) => {
    if (isTouch) return
    if (event.button !== 0) return
    event.preventDefault()
    const startMx = event.clientX
    const startMy = event.clientY
    const startPx = iconPosRef.current.x
    const startPy = iconPosRef.current.y
    const onMove = (moveEvent) => {
      setIconPos({
        x: startPx + moveEvent.clientX - startMx,
        y: startPy + moveEvent.clientY - startMy,
      })
    }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }, [isTouch])

  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        position: 'absolute',
        left: `${iconPos.x}px`,
        top: `${iconPos.y}px`,
        border: 'none',
        background: 'transparent',
        padding: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '8px',
        width: '120px',
        cursor: 'inherit',
      }}
      onMouseDown={startDrag}
      onDragStart={(event) => event.preventDefault()}
    >
      <div
        style={{
          position: 'relative',
          width: '52px',
          height: '48px',
          imageRendering: 'pixelated',
          background: 'linear-gradient(180deg,#d8ebff 0%,#9ecbff 100%)',
          border: '1px solid #6e97c8',
          boxShadow: '2px 2px 0 rgba(0,0,0,0.14)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '-1px',
            left: '6px',
            width: '18px',
            height: '8px',
            background: '#f4f8ff',
            border: '1px solid #6e97c8',
            borderBottom: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: '8px 6px 6px',
            background: '#eef6ff',
            border: '1px solid rgba(110,151,200,0.9)',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: 'translate(-42%, -50%)',
              width: 0,
              height: 0,
              borderTop: '8px solid transparent',
              borderBottom: '8px solid transparent',
              borderLeft: '13px solid #285a93',
            }}
          />
        </div>
      </div>
      <span
        style={{
          maxWidth: '120px',
          color: '#000',
          fontFamily: MAC_LIGHT_FONT_STACK,
          fontSize: '13px',
          fontWeight: 300,
          lineHeight: 1.15,
          textAlign: 'center',
          textShadow: '1px 1px 0 rgba(255,255,255,0.9)',
          wordBreak: 'break-word',
        }}
      >
        {PREVIEW_FILENAME}
      </span>
    </button>
  )
}

const GRAPH_FOLDER_IDS = new Set(['research', 'open-collective-archive'])

function CursorSparkles() {
  const [sparkles, setSparkles] = useState([])
  const nextSparkleId = useRef(0)
  const nextTrailIndex = useRef(0)
  const lastTrailPoint = useRef({ x: 0, y: 0, time: 0, active: false })
  const sparkleTimeouts = useRef([])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    const spawnSparkle = ({ x, y, src, size, lifetime, kind }) => {
      const id = nextSparkleId.current++
      setSparkles((current) => [...current, { id, x, y, src, size, kind }])
      const timeoutId = window.setTimeout(() => {
        setSparkles((current) => current.filter((sparkle) => sparkle.id !== id))
      }, lifetime)
      sparkleTimeouts.current.push(timeoutId)
    }

    const onPointerMove = (event) => {
      const now = performance.now()
      const previous = lastTrailPoint.current
      const dx = event.clientX - previous.x
      const dy = event.clientY - previous.y
      const distance = Math.hypot(dx, dy)

      if (
        previous.active &&
        distance < CURSOR_TRAIL_MIN_DISTANCE &&
        now - previous.time < CURSOR_TRAIL_MIN_INTERVAL_MS
      ) {
        return
      }

      const src = CURSOR_TRAIL_GIFS[nextTrailIndex.current % CURSOR_TRAIL_GIFS.length]
      nextTrailIndex.current += 1
      lastTrailPoint.current = { x: event.clientX, y: event.clientY, time: now, active: true }

      spawnSparkle({
        x: event.clientX,
        y: event.clientY,
        src,
        size: 26,
        lifetime: CURSOR_TRAIL_LIFETIME_MS,
        kind: 'trail',
      })
    }

    const onClick = (event) => {
      spawnSparkle({
        x: event.clientX,
        y: event.clientY,
        src: CURSOR_CLICK_GIF,
        size: 44,
        lifetime: CURSOR_CLICK_LIFETIME_MS,
        kind: 'click',
      })
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true, capture: true })
    window.addEventListener('click', onClick, { passive: true, capture: true })

    return () => {
      window.removeEventListener('pointermove', onPointerMove, { capture: true })
      window.removeEventListener('click', onClick, { capture: true })
      sparkleTimeouts.current.forEach((timeoutId) => window.clearTimeout(timeoutId))
      sparkleTimeouts.current = []
    }
  }, [])

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 2147483647,
        overflow: 'hidden',
      }}
    >
      {sparkles.map((sparkle) => (
        <img
          key={sparkle.id}
          src={sparkle.src}
          alt=""
          style={{
            position: 'absolute',
            left: `${sparkle.x}px`,
            top: `${sparkle.y}px`,
            width: `${sparkle.size}px`,
            height: `${sparkle.size}px`,
            transform: sparkle.kind === 'click' ? 'translate(-50%, -50%)' : 'translate(-35%, -70%)',
            objectFit: 'contain',
            userSelect: 'none',
          }}
        />
      ))}
    </div>
  )
}

function LoadingGlitterOverlay({ active, reducedMotion = false, viewportOverride = null }) {
  const [sparkles, setSparkles] = useState([])
  const nextSparkleId = useRef(0)
  const nextGifIndex = useRef(0)
  const sparkleTimeouts = useRef([])

  useEffect(() => {
    if (!active || typeof window === 'undefined') return undefined

    const spawnSparkle = (bandIndex = 0, bandCount = 1) => {
      const id = nextSparkleId.current++
      const src = CURSOR_TRAIL_GIFS[nextGifIndex.current % CURSOR_TRAIL_GIFS.length]
      nextGifIndex.current += 1
      const edgePadding = 24
      const viewportWidth = viewportOverride?.width ?? window.innerWidth
      const viewportHeight = viewportOverride?.height ?? window.innerHeight
      const availableWidth = Math.max(viewportWidth - edgePadding * 2, 1)
      const availableHeight = Math.max(viewportHeight - edgePadding * 2, 1)
      const bandWidth = availableWidth / Math.max(bandCount, 1)
      const x = edgePadding + bandWidth * bandIndex + Math.random() * bandWidth
      const y = edgePadding + Math.random() * availableHeight
      const size = 22 + Math.random() * 42
      const rotation = -24 + Math.random() * 48

      setSparkles((current) => [...current.slice(-LOADING_SPARKLE_MAX_COUNT), { id, x, y, src, size, rotation }])
      const timeoutId = window.setTimeout(() => {
        setSparkles((current) => current.filter((sparkle) => sparkle.id !== id))
      }, LOADING_SPARKLE_LIFETIME_MS)
      sparkleTimeouts.current.push(timeoutId)
    }

    const spawnBurst = () => {
      const count = reducedMotion ? 6 : LOADING_SPARKLE_BURST_COUNT
      for (let index = 0; index < count; index += 1) {
        spawnSparkle(index, count)
      }
    }

    const initialWaveCount = reducedMotion ? 4 : LOADING_SPARKLE_INITIAL_WAVES
    for (let waveIndex = 0; waveIndex < initialWaveCount; waveIndex += 1) {
      const timeoutId = window.setTimeout(spawnBurst, waveIndex * 32 + Math.random() * 26)
      sparkleTimeouts.current.push(timeoutId)
    }
    const intervalId = window.setInterval(spawnBurst, reducedMotion ? 150 : LOADING_SPARKLE_INTERVAL_MS)

    return () => {
      window.clearInterval(intervalId)
      sparkleTimeouts.current.forEach((timeoutId) => window.clearTimeout(timeoutId))
      sparkleTimeouts.current = []
      setSparkles([])
    }
  }, [active, reducedMotion, viewportOverride?.height, viewportOverride?.width])

  if (!active) return null

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483646,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      {sparkles.map((sparkle) => (
        <img
          key={sparkle.id}
          src={sparkle.src}
          alt=""
          style={{
            position: 'absolute',
            left: `${sparkle.x}px`,
            top: `${sparkle.y}px`,
            width: `${sparkle.size}px`,
            height: `${sparkle.size}px`,
            transform: `translate(-50%, -50%) rotate(${sparkle.rotation}deg)`,
            objectFit: 'contain',
            userSelect: 'none',
          }}
        />
      ))}
    </div>
  )
}

export default function App() {
  const responsive = useResponsiveShell()
  const {
    isTouch,
    viewportWidth,
    viewportHeight,
    prefersReducedMotion,
  } = responsive
  const isMobileLayout = shouldUseMobileLayout({ viewportWidth, isTouch })
  const [route, setRoute] = useState(() =>
    parseRouteFromHash(typeof window !== 'undefined' ? window.location.hash : ''),
  )
  usePhoneZoomLock(isMobileLayout && (route.type === 'about' || (route.type === 'folder' && ZOOM_LOCKED_FOLDER_IDS.has(route.folderId))))
  const [aboutBrowserHistory, setAboutBrowserHistory] = useState(() => {
    const initialRoute = parseRouteFromHash(typeof window !== 'undefined' ? window.location.hash : '')
    const initialEntry = getAboutHistoryEntry(initialRoute)
    return { entries: [initialEntry], index: 0 }
  })
  const [aboutBrowserReloadKey, setAboutBrowserReloadKey] = useState(0)
  const [openedAboutFolderIds, setOpenedAboutFolderIds] = useState([])
  const [isPreviewOpen, setIsPreviewOpen] = useState(false)
  const [hasOpenedPreview, setHasOpenedPreview] = useState(false)
  const [editorCorners, setEditorCorners] = useState([null, null, null, null])
  const [activeEditorCorner, setActiveEditorCorner] = useState(0)
  const [snapshotLabel, setSnapshotLabel] = useState('')
  const [savedSnapshots, setSavedSnapshots] = useState([])
  const pendingRoomNavigationRef = useRef(0)
  const [visitedRoomHistory, setVisitedRoomHistory] = useState([])
  const [transitionSnapshot, setTransitionSnapshot] = useState(null)
  const [isSceneTransitioning, setIsSceneTransitioning] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return

    try {
      const storedValue = window.localStorage.getItem(HOME_EDITOR_STORAGE_KEY)
      if (!storedValue) return

      const parsedValue = JSON.parse(storedValue)

      if (Array.isArray(parsedValue.editorCorners) && parsedValue.editorCorners.length === 4) {
        setEditorCorners(
          parsedValue.editorCorners.map((corner) =>
            Array.isArray(corner) && corner.length === 3 && corner.every((value) => Number.isFinite(value)) ? corner : null,
          ),
        )
      }

      if (parsedValue.activeEditorCorner == null || Number.isInteger(parsedValue.activeEditorCorner)) {
        setActiveEditorCorner(parsedValue.activeEditorCorner ?? null)
      }

      if (typeof parsedValue.snapshotLabel === 'string') {
        setSnapshotLabel(parsedValue.snapshotLabel)
      }

      if (Array.isArray(parsedValue.savedSnapshots)) {
        setSavedSnapshots(
          parsedValue.savedSnapshots
            .filter(
              (snapshot) =>
                snapshot &&
                typeof snapshot.label === 'string' &&
                Array.isArray(snapshot.corners) &&
                snapshot.corners.length === 4 &&
                snapshot.corners.every(
                  (corner) => Array.isArray(corner) && corner.length === 3 && corner.every((value) => Number.isFinite(value)),
                ),
            )
            .map((snapshot, index) => ({
              id: typeof snapshot.id === 'string' ? snapshot.id : `stored-${index}`,
              label: snapshot.label,
              corners: snapshot.corners,
            })),
        )
      }
    } catch {
      // Ignore malformed persisted editor state and continue with defaults.
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return

    const payload = {
      editorCorners,
      activeEditorCorner,
      snapshotLabel,
      savedSnapshots,
    }

    try {
      window.localStorage.setItem(HOME_EDITOR_STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignore storage write failures.
    }
  }, [activeEditorCorner, editorCorners, savedSnapshots, snapshotLabel])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined

    if (!window.location.hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${HOME_HASH}`)
    } else if (!HOME_EDITOR_ENABLED && window.location.hash === HOME_EDITOR_HASH) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${HOME_HASH}`)
    }

    const syncFromHash = () => {
      const nextRoute = parseRouteFromHash(window.location.hash)
      setRoute(nextRoute)
      if (nextRoute.type === 'about' || nextRoute.type === 'folder') {
        const nextEntry = getAboutHistoryEntry(nextRoute)
        setAboutBrowserHistory((current) => {
          if (current.entries[current.index] === nextEntry) return current
          const existingIndex = current.entries.lastIndexOf(nextEntry)
          if (existingIndex >= 0) return { ...current, index: existingIndex }
          const nextEntries = current.entries.slice(0, current.index + 1)
          nextEntries.push(nextEntry)
          return { entries: nextEntries, index: nextEntries.length - 1 }
        })
      }
    }

    syncFromHash()
    window.addEventListener('hashchange', syncFromHash)
    return () => window.removeEventListener('hashchange', syncFromHash)
  }, [])

  useEffect(() => {
    const sparkleAssets = [...CURSOR_TRAIL_GIFS, CURSOR_CLICK_GIF]
    sparkleAssets.forEach((src) => {
      const image = new Image()
      image.src = src
    })
  }, [])

  useLayoutEffect(() => {
    modelPreloader.setCacheLimit(isMobileLayout ? 2 : Infinity)
    modelPreloader.enter(route.type === 'room' ? getRoomAssetUrl(route.roomIndex, isMobileLayout) : route.type === 'home' ? getHomeAssetUrl(isMobileLayout) : null)
  }, [route.type, route.roomIndex, isMobileLayout])

  useEffect(() => {
    const refresh = () => modelPreloader.refresh()
    const connection = navigator.connection
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    connection?.addEventListener('change', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      connection?.removeEventListener('change', refresh)
    }
  }, [])

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return

    if (route.type === 'home-editor' || isTouch) {
      document.documentElement.style.removeProperty('--app-cursor')
      document.documentElement.style.removeProperty('--app-hover-cursor')
      return
    }

    // Key cursor appears only over the room doors (DoorHitArea); everywhere else uses the normal cursor.
    document.documentElement.style.removeProperty('--app-cursor')
    document.documentElement.style.setProperty('--app-hover-cursor', 'pointer')
  }, [isTouch, route.type])

  const clearTransitionCover = useCallback(() => {
    setTransitionSnapshot(null)
    setIsSceneTransitioning(false)
  }, [])

  const handleHomeReady = useCallback(() => {
    clearTransitionCover()
    modelPreloader.ready(getHomeAssetUrl(isMobileLayout), roomPreloadPlan(null, isMobileLayout))
  }, [clearTransitionCover, isMobileLayout])

  const handleRoomReady = useCallback(() => {
    clearTransitionCover()
    modelPreloader.ready(getRoomAssetUrl(route.roomIndex, isMobileLayout), roomPreloadPlan(route.roomIndex, isMobileLayout))
  }, [clearTransitionCover, route.roomIndex, isMobileLayout])

  const beginSceneTransition = useCallback(() => {
    setIsSceneTransitioning(true)
    setTransitionSnapshot(captureCurrentCanvasFrame())
  }, [])

  const openRoom = useCallback((roomNumber) => {
    const navigationId = pendingRoomNavigationRef.current + 1
    pendingRoomNavigationRef.current = navigationId
    beginSceneTransition()
    setVisitedRoomHistory(route.type === 'room' ? [route.roomIndex] : [])
    prepareRoomNavigation(roomNumber - 1, isMobileLayout)
    if (pendingRoomNavigationRef.current !== navigationId) return
    navigateWithHash(`#${ROOM_HASH_PREFIX}${roomNumber}`)
  }, [beginSceneTransition, route, isMobileLayout])

  const openNextRoom = useCallback((roomNumber) => {
    const nextRoomNumber = roomNumber >= ROOM_FILES.length ? 1 : roomNumber + 1
    const navigationId = pendingRoomNavigationRef.current + 1
    pendingRoomNavigationRef.current = navigationId
    beginSceneTransition()
    if (route.type === 'room') {
      setVisitedRoomHistory((current) => [...current, route.roomIndex])
    }
    prepareRoomNavigation(nextRoomNumber - 1, isMobileLayout)
    if (pendingRoomNavigationRef.current !== navigationId) return
    navigateWithHash(`#${ROOM_HASH_PREFIX}${nextRoomNumber}`)
  }, [beginSceneTransition, route, isMobileLayout])

  const openPreviousRoom = useCallback(() => {
    const previousRoomIndex = visitedRoomHistory[visitedRoomHistory.length - 1]
    if (previousRoomIndex == null) return

    const navigationId = pendingRoomNavigationRef.current + 1
    pendingRoomNavigationRef.current = navigationId
    beginSceneTransition()
    setVisitedRoomHistory((current) => current.slice(0, -1))
    prepareRoomNavigation(previousRoomIndex, isMobileLayout)
    if (pendingRoomNavigationRef.current !== navigationId) return
    navigateWithHash(`#${ROOM_HASH_PREFIX}${previousRoomIndex + 1}`)
  }, [beginSceneTransition, visitedRoomHistory, isMobileLayout])

  const closeRoom = useCallback(() => {
    setIsPreviewOpen(false)
    setHasOpenedPreview(true)
    setVisitedRoomHistory([])
    beginSceneTransition()
    navigateWithHash(isMobileLayout ? HOUSE_HASH : HOME_HASH)
  }, [beginSceneTransition, isMobileLayout])

  const openAbout = useCallback(() => {
    setAboutBrowserHistory((current) => {
      if (current.entries[current.index] === ABOUT_HOME_TAB.id) return current
      const nextEntries = current.entries.slice(0, current.index + 1)
      nextEntries.push(ABOUT_HOME_TAB.id)
      return { entries: nextEntries, index: nextEntries.length - 1 }
    })
    navigateWithHash(ABOUT_HASH)
  }, [])

  const closeAbout = useCallback(() => {
    setIsPreviewOpen(false)
    setHasOpenedPreview(true)
    navigateWithHash(isMobileLayout ? HOUSE_HASH : HOME_HASH)
  }, [isMobileLayout])

  const openFolder = useCallback((folderId, folderDetailId = null, folderImageIndex = null) => {
    setAboutBrowserHistory((current) => {
      const nextEntry = getFolderRouteKey(folderId, folderDetailId, folderImageIndex)
      if (!folderId || !FOLDER_MAP.has(folderId) || current.entries[current.index] === nextEntry) return current
      const nextEntries = current.entries.slice(0, current.index + 1)
      nextEntries.push(nextEntry)
      return { entries: nextEntries, index: nextEntries.length - 1 }
    })
    navigateWithHash(getHashForAboutHistoryEntry(getFolderRouteKey(folderId, folderDetailId, folderImageIndex)))
  }, [])

  const openSubmitRoom = useCallback(() => {
    openFolder('submit-room')
  }, [openFolder])

  const rememberAboutFolderOpen = useCallback((folderId) => {
    if (!folderId || !FOLDER_MAP.has(folderId)) return
    setOpenedAboutFolderIds((current) => (current.includes(folderId) ? current : [...current, folderId]))
  }, [])

  const navigateAboutHistory = useCallback((direction) => {
    setAboutBrowserHistory((current) => {
      const nextIndex = current.index + direction
      if (nextIndex < 0 || nextIndex >= current.entries.length) return current

      navigateWithHash(getHashForAboutHistoryEntry(current.entries[nextIndex]))
      return { ...current, index: nextIndex }
    })
  }, [])

  const reloadAboutHistory = useCallback(() => {
    setAboutBrowserReloadKey((current) => current + 1)
  }, [])

  const closePreview = useCallback(() => {
    setIsPreviewOpen(false)
    setHasOpenedPreview(true)
    navigateWithHash(isMobileLayout ? HOUSE_HASH : HOME_HASH)
  }, [isMobileLayout])

  const openPreview = useCallback(() => {
    setHasOpenedPreview(true)
    setIsPreviewOpen(true)
    navigateWithHash(HOME_HASH)
  }, [])

  const openHomeEditor = useCallback(() => {
    navigateWithHash(HOME_EDITOR_HASH)
  }, [])

  const closeHomeEditor = useCallback(() => {
    navigateWithHash(HOME_HASH)
  }, [])

  const setEditorCornerPoint = useCallback(
    (point) => {
      if (activeEditorCorner == null) return

      setEditorCorners((currentCorners) =>
        currentCorners.map((corner, index) => (index === activeEditorCorner ? point : corner)),
      )
      setActiveEditorCorner(null)
    },
    [activeEditorCorner],
  )

  const setEditorCornerValue = useCallback((cornerIndex, axisIndex, rawValue) => {
    setEditorCorners((currentCorners) => {
      const nextCorners = [...currentCorners]
      const currentCorner = currentCorners[cornerIndex] ? [...currentCorners[cornerIndex]] : [0, 0, 0]
      const parsedValue = Number.parseFloat(rawValue)
      currentCorner[axisIndex] = Number.isFinite(parsedValue) ? parsedValue : 0
      nextCorners[cornerIndex] = currentCorner
      return nextCorners
    })
  }, [])

  const resetEditorCorner = useCallback((cornerIndex) => {
    setEditorCorners((currentCorners) => currentCorners.map((corner, index) => (index === cornerIndex ? null : corner)))
  }, [])

  const resetAllEditorCorners = useCallback(() => {
    setEditorCorners([null, null, null, null])
    setActiveEditorCorner(0)
  }, [])

  const writeSnapshot = useCallback(() => {
    if (!snapshotLabel.trim()) return
    if (editorCorners.some((corner) => !corner)) return

    setSavedSnapshots((currentSnapshots) => [
      {
        id: `${Date.now()}`,
        label: snapshotLabel.trim(),
        corners: editorCorners.map((corner) => [...corner]),
      },
      ...currentSnapshots,
    ])
    setSnapshotLabel('')
  }, [editorCorners, snapshotLabel])

  const snapshotExport = JSON.stringify(
    savedSnapshots.map((snapshot) => ({
      label: snapshot.label,
      corners: snapshot.corners.map((corner) => corner.map((value) => Number(value.toFixed(3)))),
    })),
    null,
    2,
  )
  const sceneTransitionLayer = (
    <>
      <SceneTransitionCover snapshot={transitionSnapshot} />
      <LoadingGlitterOverlay active={isSceneTransitioning} reducedMotion={prefersReducedMotion} />
    </>
  )

  if (route.type === 'room') {
    const roomNumber = route.roomIndex + 1
    const roomFile = ROOM_FILES[route.roomIndex]
    return (
      <>
        <RoomPage
          roomNumber={roomNumber}
          roomFile={roomFile}
          cameraDefault={ROOM_CAMERA_DEFAULTS[route.roomIndex] ?? ROOM_CAMERA_DEFAULTS[0]}
          onBack={openPreviousRoom}
          onHome={closeRoom}
          onOpenNextRoom={() => openNextRoom(roomNumber)}
          onOpenSubmit={openSubmitRoom}
          canGoBack={visitedRoomHistory.length > 0}
          previousRoomIndex={visitedRoomHistory[visitedRoomHistory.length - 1]}
          onReady={handleRoomReady}
          isMobileLayout={isMobileLayout}
        />
        {sceneTransitionLayer}
        {!isMobileLayout && !isTouch && !prefersReducedMotion && <CursorSparkles />}
      </>
    )
  }

  if (route.type === 'about') {
    return (
      <>
        <AboutPage
          key={`about-${aboutBrowserReloadKey}`}
          onBackHome={closeAbout}
          onShowAbout={openAbout}
          onOpenFolder={openFolder}
          onBrowserBack={() => navigateAboutHistory(-1)}
          onBrowserForward={() => navigateAboutHistory(1)}
          onBrowserReload={reloadAboutHistory}
          canBrowserGoBack={aboutBrowserHistory.index > 0}
          canBrowserGoForward={aboutBrowserHistory.index < aboutBrowserHistory.entries.length - 1}
          openedFolderIds={openedAboutFolderIds}
          onRememberFolderOpen={rememberAboutFolderOpen}
          isTouch={isTouch}
        />
        {sceneTransitionLayer}
        {!isMobileLayout && !isTouch && !prefersReducedMotion && <CursorSparkles />}
      </>
    )
  }

  if (route.type === 'folder') {
    return (
      <>
        <AboutPage
          key={`about-${aboutBrowserReloadKey}`}
          onBackHome={closeAbout}
          onShowAbout={openAbout}
          onOpenFolder={openFolder}
          onBrowserBack={() => navigateAboutHistory(-1)}
          onBrowserForward={() => navigateAboutHistory(1)}
          onBrowserReload={reloadAboutHistory}
          canBrowserGoBack={aboutBrowserHistory.index > 0}
          canBrowserGoForward={aboutBrowserHistory.index < aboutBrowserHistory.entries.length - 1}
          activeFolderId={route.folderId}
          activeFolderDetailId={route.folderDetailId}
          activeFolderImageIndex={route.folderImageIndex}
          openedFolderIds={openedAboutFolderIds}
          onRememberFolderOpen={rememberAboutFolderOpen}
          isTouch={isTouch}
        />
        {sceneTransitionLayer}
        {/* no sparkle trail over the two diagrams: it competes with the nodes */}
        {!isMobileLayout && !isTouch && !prefersReducedMotion && !GRAPH_FOLDER_IDS.has(route.folderId) && <CursorSparkles />}
      </>
    )
  }

  if (route.type === 'home-editor') {
    const canWriteSnapshot = snapshotLabel.trim().length > 0 && editorCorners.every((corner) => Boolean(corner))

    return (
      <div
        style={{
          width: '100vw',
          height: '100dvh',
          position: 'relative',
          backgroundColor: '#fff',
          overflow: 'hidden',
        }}
      >
        <HomeEditorScene
          corners={editorCorners}
          activeCornerIndex={activeEditorCorner}
          onPickPoint={setEditorCornerPoint}
        />

        <div
          style={{
            position: 'absolute',
            top: '24px',
            left: '24px',
            zIndex: 50,
            width: 'min(420px, calc(100vw - 48px))',
            maxHeight: 'calc(100dvh - 48px)',
            overflowY: 'auto',
            padding: '16px',
            background: 'rgba(255,255,255,0.94)',
            border: '1px solid rgba(0,0,0,0.14)',
            borderRadius: '16px',
            boxShadow: '0 14px 34px rgba(0,0,0,0.14)',
            fontFamily: ARIAL_FONT_STACK,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
            <div>
              <div style={{ fontSize: '18px', lineHeight: 1.1, color: '#111' }}>home editor</div>
              <div style={{ fontSize: '12px', color: 'rgba(0,0,0,0.65)', marginTop: '4px' }}>
                Pick a corner, then click somewhere on the house to set it.
              </div>
            </div>
            <button
              type="button"
              onClick={closeHomeEditor}
              style={{
                border: '1px solid rgba(0,0,0,0.14)',
                background: '#fff',
                color: '#111',
                borderRadius: '999px',
                padding: '6px 10px',
                fontSize: '12px',
              }}
            >
              back home
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '14px', marginBottom: '10px' }}>
            {editorCorners.map((corner, index) => {
              const isSelected = activeEditorCorner === index
              const isSet = Boolean(corner)
              return (
                <button
                  key={`corner-button-${index}`}
                  type="button"
                  onClick={() => setActiveEditorCorner(index)}
                  style={{
                    border: isSelected ? '2px solid #ff6b6b' : '1px solid rgba(0,0,0,0.14)',
                    background: isSelected ? 'rgba(255,107,107,0.08)' : '#fff',
                    color: '#111',
                    borderRadius: '999px',
                    padding: '6px 10px',
                    fontSize: '12px',
                  }}
                >
                  {`corner ${index + 1}${isSet ? ' set' : ''}`}
                </button>
              )
            })}
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
            {editorCorners.map((_, index) => (
              <button
                key={`corner-reset-${index}`}
                type="button"
                onClick={() => resetEditorCorner(index)}
                style={{
                  border: '1px solid rgba(0,0,0,0.14)',
                  background: '#fff',
                  color: '#111',
                  borderRadius: '999px',
                  padding: '6px 10px',
                  fontSize: '12px',
                }}
              >
                {`reset ${index + 1}`}
              </button>
            ))}
            <button
              type="button"
              onClick={resetAllEditorCorners}
              style={{
                border: '1px solid rgba(0,0,0,0.14)',
                background: '#fff',
                color: '#111',
                borderRadius: '999px',
                padding: '6px 10px',
                fontSize: '12px',
              }}
            >
              reset all
            </button>
          </div>

          <div style={{ marginBottom: '12px', fontSize: '12px', lineHeight: 1.55, color: '#222' }}>
            <div style={{ marginBottom: '6px', color: 'rgba(0,0,0,0.65)' }}>
              {activeEditorCorner == null ? 'no corner armed' : `waiting for click to set corner ${activeEditorCorner + 1}`}
            </div>
            {editorCorners.map((corner, index) => (
              <div key={`corner-readout-${index}`}>
                {corner
                  ? `corner ${index + 1}: [${corner.map((value) => value.toFixed(3)).join(', ')}]`
                  : `corner ${index + 1}: not set`}
              </div>
            ))}
          </div>

          <div style={{ marginBottom: '12px' }}>
            {editorCorners.map((corner, index) => (
              <div
                key={`corner-inputs-${index}`}
                style={{
                  padding: '10px',
                  border: '1px solid rgba(0,0,0,0.1)',
                  borderRadius: '12px',
                  marginBottom: '8px',
                  background: activeEditorCorner === index ? 'rgba(255,107,107,0.06)' : 'rgba(255,255,255,0.8)',
                }}
              >
                <div style={{ fontSize: '12px', color: '#111', marginBottom: '8px' }}>{`corner ${index + 1}`}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '8px' }}>
                  {['x', 'y', 'z'].map((axisLabel, axisIndex) => (
                    <label key={`${index}-${axisLabel}`} style={{ display: 'block', fontSize: '11px', color: 'rgba(0,0,0,0.65)' }}>
                      {axisLabel}
                      <input
                        type="number"
                        step="0.001"
                        value={corner ? corner[axisIndex] : 0}
                        onChange={(event) => setEditorCornerValue(index, axisIndex, event.target.value)}
                        style={{
                          width: '100%',
                          marginTop: '4px',
                          border: '1px solid rgba(0,0,0,0.14)',
                          borderRadius: '8px',
                          padding: '7px 8px',
                          fontSize: '12px',
                          fontFamily: 'monospace',
                          boxSizing: 'border-box',
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
            <input
              type="text"
              value={snapshotLabel}
              onChange={(event) => setSnapshotLabel(event.target.value)}
              placeholder="snapshot label"
              style={{
                flex: 1,
                border: '1px solid rgba(0,0,0,0.14)',
                borderRadius: '999px',
                padding: '8px 12px',
                fontSize: '12px',
                fontFamily: ARIAL_FONT_STACK,
              }}
            />
            <button
              type="button"
              onClick={writeSnapshot}
              disabled={!canWriteSnapshot}
              style={{
                border: '1px solid rgba(0,0,0,0.14)',
                background: canWriteSnapshot ? '#111' : 'rgba(0,0,0,0.08)',
                color: canWriteSnapshot ? '#fff' : 'rgba(0,0,0,0.45)',
                borderRadius: '999px',
                padding: '8px 12px',
                fontSize: '12px',
              }}
            >
              write snapshot
            </button>
          </div>

          <div style={{ fontSize: '12px', lineHeight: 1.5, color: 'rgba(0,0,0,0.65)', marginBottom: '10px' }}>
            Snapshot writing is enabled once all four corners are set and the label field is filled in.
          </div>

          <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '6px', color: '#111' }}>saved snapshots</div>
          <div style={{ marginBottom: '10px', fontSize: '12px', lineHeight: 1.5, color: '#222' }}>
            {savedSnapshots.length === 0
              ? 'No snapshots yet.'
              : savedSnapshots.map((snapshot, index) => (
                  <div key={snapshot.id}>
                    {`${index + 1}. ${snapshot.label}: ${snapshot.corners.map((corner) => `[${corner.map((value) => value.toFixed(3)).join(', ')}]`).join(' ')}`}
                  </div>
                ))}
          </div>

          <textarea
            readOnly
            value={snapshotExport}
            aria-label="Saved snapshot coordinates"
            style={{
              width: '100%',
              minHeight: '180px',
              resize: 'vertical',
              border: '1px solid rgba(0,0,0,0.12)',
              borderRadius: '10px',
              padding: '10px',
              fontFamily: 'monospace',
              fontSize: '11px',
              lineHeight: 1.45,
              background: 'rgba(255,255,255,0.9)',
              color: '#111',
            }}
          />
        </div>
      </div>
    )
  }

  const shouldShowHouse = true
  const shouldShowHomeHeader = true

  return (
    <div
      style={{
        width: '100vw',
        height: '100dvh',
        position: 'relative',
        cursor: 'inherit',
        backgroundColor: '#fff',
        overflow: 'hidden',
      }}
    >
      {/* Nana's private way to her calendar (public/calendar/): an invisible square in the top-left corner of the home page */}
      <a
        href="calendar/"
        aria-label="calendar"
        tabIndex={-1}
        style={{ position: 'absolute', left: 0, top: 0, width: '32px', height: 'calc(32px + env(safe-area-inset-top))', zIndex: 60, opacity: 0, cursor: 'inherit' }}
      />
      {/* intro (public/narrator/narrator.js): house, hint and doors stay hidden (but keep loading) while she tells the story */}
      <style>{'.hub-house,.hub-hint{transition:opacity .6s ease!important}[data-ass-intro="1"] .hub-house,[data-ass-intro="1"] .hub-hint{opacity:0!important;pointer-events:none!important}'}</style>
      <div
        className="hub-house"
        style={{
          position: 'absolute',
          inset: isMobileLayout ? `${viewportHeight < 500 ? 'calc(76px + env(safe-area-inset-top))' : 'calc(126px + env(safe-area-inset-top))'} 0 calc(56px + env(safe-area-inset-bottom))` : 0,
          opacity: shouldShowHouse ? 1 : 0,
          pointerEvents: shouldShowHouse ? 'auto' : 'none',
          transition: 'opacity 180ms ease',
        }}
        aria-hidden={!shouldShowHouse}
      >
        {shouldShowHouse && (
          <HomeScene
            onModelLoaded={undefined}
            onOpenRoom={openRoom}
            onReady={handleHomeReady}
            isMobileLayout={isMobileLayout}
          />
        )}
      </div>

      {shouldShowHomeHeader && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: isMobileLayout ? 'max(20px, env(safe-area-inset-top))' : `${HOME_HEADER_TOP}px`,
            transform: 'translateX(-50%)',
            zIndex: 40,
            display: 'flex',
            flexDirection: isMobileLayout && viewportHeight < 500 ? 'row' : 'column',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          {shouldShowHouse && (
            <img
              src={HOME_WELCOME_GIF}
              alt=""
              aria-hidden="true"
              style={{ width: isMobileLayout ? (viewportHeight < 500 ? '72px' : '104px') : '124px', height: 'auto', display: 'block' }}
            />
          )}
          {(!shouldShowHouse || isPreviewOpen) && (
            <img
              src={HOME_WELCOME_GIF}
              alt=""
              aria-hidden="true"
              style={{ width: isMobileLayout ? (viewportHeight < 500 ? '72px' : '104px') : '124px', height: 'auto', display: 'block', visibility: 'hidden' }}
            />
          )}

          <button
            type="button"
            onClick={openAbout}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#000',
              padding: isMobileLayout ? '10px 0' : 0,
              minHeight: isMobileLayout ? '44px' : undefined,
              width: isMobileLayout ? '190px' : '220px',
              fontFamily: ARIAL_FONT_STACK,
              fontSize: isMobileLayout ? '22px' : '25px',
              fontWeight: 400,
              letterSpacing: '0.01em',
              lineHeight: 1,
              textAlign: 'center',
              textTransform: 'lowercase',
              cursor: 'inherit',
            }}
          >
            {HOME_TITLE}
          </button>
        </div>
      )}

      {isMobileLayout && (
        <p className="hub-hint" style={{ position: 'absolute', bottom: 'max(16px, env(safe-area-inset-bottom))', left: 12, right: 12, margin: 0, textAlign: 'center', font: '13px Arial, sans-serif', color: '#555', pointerEvents: 'none' }}>
          drag to turn the house · tap a door to enter
        </p>
      )}
      {/* Video preview launcher removed */}
      {sceneTransitionLayer}
          {!isMobileLayout && !isTouch && !prefersReducedMotion && <CursorSparkles />}
    </div>
  )
}
