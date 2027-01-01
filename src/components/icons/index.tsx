// Every icon on the site. Objects come from our own brass set (public/icons/brass); arrows, ticks, plus and
// the like stay as plain lines. Same names as lucide-react, so an icon is used the same way either way.
import { createElement } from "react";
import type { LucideIcon, LucideProps } from "lucide-react";
import { Bomb as BombLine, BarChart3 as BarChart3Line, Palette as PaletteLine, CircleUser as CircleUserLine, Settings2 as Settings2Line, MessageSquarePlus as MessageSquarePlusLine, Pin as PinLine, Activity as ActivityLine, Armchair as ArmchairLine, ArrowLeftRight as ArrowLeftRightLine, Award as AwardLine, BadgeCheck as BadgeCheckLine, Banknote as BanknoteLine, Bell as BellLine, BellRing as BellRingLine, BookOpen as BookOpenLine, BookmarkPlus as BookmarkPlusLine, Bug as BugLine, Calendar as CalendarLine, CalendarCheck as CalendarCheckLine, CalendarClock as CalendarClockLine, CalendarDays as CalendarDaysLine, CalendarPlus as CalendarPlusLine, Camera as CameraLine, CircleDollarSign as CircleDollarSignLine, CircleUserRound as CircleUserRoundLine, ClipboardCheck as ClipboardCheckLine, ClipboardList as ClipboardListLine, Clock as ClockLine, Coffee as CoffeeLine, Coins as CoinsLine, Copy as CopyLine, Crown as CrownLine, Dices as DicesLine, Download as DownloadLine, Edit2 as Edit2Line, Ellipsis as EllipsisLine, Eye as EyeLine, EyeOff as EyeOffLine, Flag as FlagLine, Flame as FlameLine, FlaskConical as FlaskConicalLine, Globe as GlobeLine, Hammer as HammerLine, HandCoins as HandCoinsLine, HelpCircle as HelpCircleLine, History as HistoryLine, Hourglass as HourglassLine, House as HouseLine, IdCard as IdCardLine, Image as ImageLine, ImagePlus as ImagePlusLine, Inbox as InboxLine, Info as InfoLine, KeyRound as KeyRoundLine, Layers as LayersLine, Lightbulb as LightbulbLine, LineChart as LineChartLine, Link2 as Link2Line, ListOrdered as ListOrderedLine, ListTree as ListTreeLine, Lock as LockLine, LockOpen as LockOpenLine, LogIn as LogInLine, LogOut as LogOutLine, Mail as MailLine, MapPin as MapPinLine, Medal as MedalLine, MessageCircle as MessageCircleLine, MessageCirclePlus as MessageCirclePlusLine, MessageSquareText as MessageSquareTextLine, MonitorPlay as MonitorPlayLine, PartyPopper as PartyPopperLine, Pause as PauseLine, Pencil as PencilLine, Pizza as PizzaLine, Play as PlayLine, QrCode as QrCodeLine, Receipt as ReceiptLine, RefreshCw as RefreshCwLine, RotateCcw as RotateCcwLine, Scale as ScaleLine, ScrollText as ScrollTextLine, Search as SearchLine, Settings as SettingsLine, Share2 as Share2Line, Shield as ShieldLine, ShieldCheck as ShieldCheckLine, Shuffle as ShuffleLine, Skull as SkullLine, Smartphone as SmartphoneLine, Spade as SpadeLine, Sparkles as SparklesLine, Star as StarLine, Swords as SwordsLine, Timer as TimerLine, Trash2 as Trash2Line, TrendingUp as TrendingUpLine, Trophy as TrophyLine, Undo2 as Undo2Line, User as UserLine, UserCircle as UserCircleLine, UserCog as UserCogLine, UserPlus as UserPlusLine, UserRound as UserRoundLine, Users as UsersLine, Volume2 as Volume2Line, Vote as VoteLine, Wallet as WalletLine, Wrench as WrenchLine } from "lucide-react";

export type { LucideIcon, LucideProps };
export { AlertTriangle, ArrowDown, ArrowDownLeft, ArrowDownRight, ArrowLeft, ArrowRight, ArrowRightSquare, ArrowUp, ArrowUpDown, ArrowUpRight, BellOff, CalendarX2, Check, CheckCheck, CheckCircle, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUp, CircleCheck, CircleChevronDown, Club, Compass, Crop, Delete, Diamond, ExternalLink, GitMerge, Handshake, Heart, Keyboard, Loader2, LoaderCircle, Maximize2, Menu, Minimize2, Minus, MonitorSmartphone, Moon, MoreHorizontal, Move, Plus, Radio, Repeat, Save, Send, Share, ShieldAlert, ShieldOff, ShieldX, Smile, SquarePlus, Sun, TabletSmartphone, TrendingDown, TriangleAlert, UserMinus, UserX, Volume1, VolumeX, X, ZoomIn } from "lucide-react";

/** Below this a brass object is only a smudge, so the line drawing is used. */
const SMALLEST = 17;

/** One of the brass pictures, drawn a little bigger than a line icon because it has soft edges. */
export function Brass({ name, size = 24, className = "" }: { name: string; size?: number | string; className?: string }) {
  const px = Math.round(Number(size) * 1.15) || 28;
  // eslint-disable-next-line @next/next/no-img-element -- tiny fixed files, nothing for the image service to do
  return <img src={`/icons/brass/${name}.webp`} alt="" aria-hidden="true" width={px} height={px} draggable={false} className={`inline-block max-w-none shrink-0 object-contain ${className}`} style={{ width: px, height: px }} />;
}

function brass(name: string, Line: LucideIcon): LucideIcon {
  const Icon = (props: LucideProps) => {
    // A label means the picture is the only thing saying it, so the line drawing keeps it.
    if (Number(props.size ?? 24) < SMALLEST || props["aria-label"]) return createElement(Line, props);
    return <Brass name={name} size={props.size} className={props.className} />;
  };
  Icon.displayName = `Brass(${name})`;
  return Icon as unknown as LucideIcon;
}

export const Activity = brass("health", ActivityLine);
export const Armchair = brass("seat", ArmchairLine);
export const ArrowLeftRight = brass("sort", ArrowLeftRightLine);
export const Award = brass("ready", AwardLine);
export const BadgeCheck = brass("ready", BadgeCheckLine);
export const Banknote = brass("money", BanknoteLine);
export const Bell = brass("bell", BellLine);
export const BellRing = brass("bell", BellRingLine);
export const BookOpen = brass("rules", BookOpenLine);
export const BookmarkPlus = brass("keep", BookmarkPlusLine);
export const Bug = brass("fix", BugLine);
export const Calendar = brass("dates", CalendarLine);
export const CalendarCheck = brass("polls", CalendarCheckLine);
export const CalendarClock = brass("tonight", CalendarClockLine);
export const CalendarDays = brass("dates", CalendarDaysLine);
export const CalendarPlus = brass("dates", CalendarPlusLine);
export const Camera = brass("camera", CameraLine);
export const CircleDollarSign = brass("money", CircleDollarSignLine);
export const CircleUserRound = brass("me", CircleUserRoundLine);
export const ClipboardCheck = brass("list", ClipboardCheckLine);
export const ClipboardList = brass("list", ClipboardListLine);
export const Clock = brass("levelagain", ClockLine);
export const Coffee = brass("break", CoffeeLine);
export const Coins = brass("count", CoinsLine);
export const Copy = brass("holdem", CopyLine);
export const Crown = brass("crown", CrownLine);
export const Dices = brass("shuffle", DicesLine);
export const Download = brass("download", DownloadLine);
export const Edit2 = brass("fix", Edit2Line);
export const Ellipsis = brass("more", EllipsisLine);
export const Eye = brass("eye", EyeLine);
export const EyeOff = brass("eyeoff", EyeOffLine);
export const Flag = brass("end", FlagLine);
export const Flame = brass("flame", FlameLine);
export const FlaskConical = brass("flask", FlaskConicalLine);
export const Globe = brass("group", GlobeLine);
export const Hammer = brass("fix", HammerLine);
export const HandCoins = brass("takeout", HandCoinsLine);
export const HelpCircle = brass("help", HelpCircleLine);
export const History = brass("nights", HistoryLine);
export const Hourglass = brass("shotclock", HourglassLine);
export const House = brass("home", HouseLine);
export const IdCard = brass("guest", IdCardLine);
export const Image = brass("picture", ImageLine);
export const ImagePlus = brass("picture", ImagePlusLine);
export const Inbox = brass("mail", InboxLine);
export const Info = brass("help", InfoLine);
export const KeyRound = brass("host", KeyRoundLine);
export const Layers = brass("sidepots", LayersLine);
export const Lightbulb = brass("new", LightbulbLine);
export const LineChart = brass("chart", LineChartLine);
export const Link2 = brass("link", Link2Line);
export const ListOrdered = brass("list", ListOrderedLine);
export const ListTree = brass("log", ListTreeLine);
export const Lock = brass("lock", LockLine);
export const LockOpen = brass("lock", LockOpenLine);
export const LogIn = brass("leave", LogInLine);
export const LogOut = brass("leave", LogOutLine);
export const Mail = brass("mail", MailLine);
export const MapPin = brass("pin", MapPinLine);
export const Medal = brass("ready", MedalLine);
export const MessageCircle = brass("message", MessageCircleLine);
export const MessageCirclePlus = brass("message", MessageCirclePlusLine);
export const MessageSquareText = brass("message", MessageSquareTextLine);
export const MonitorPlay = brass("tv", MonitorPlayLine);
export const PartyPopper = brass("gift", PartyPopperLine);
export const Pause = brass("break", PauseLine);
export const Pencil = brass("fix", PencilLine);
export const Pizza = brass("food", PizzaLine);
export const Play = brass("play", PlayLine);
export const QrCode = brass("code", QrCodeLine);
export const Receipt = brass("receipt", ReceiptLine);
export const RefreshCw = brass("again", RefreshCwLine);
export const RotateCcw = brass("again", RotateCcwLine);
export const Scale = brass("scales", ScaleLine);
export const ScrollText = brass("log", ScrollTextLine);
export const Search = brass("search", SearchLine);
export const Settings = brass("gear", SettingsLine);
export const Share2 = brass("share", Share2Line);
export const Shield = brass("shield", ShieldLine);
export const ShieldCheck = brass("shield", ShieldCheckLine);
export const Shuffle = brass("shuffle", ShuffleLine);
export const Skull = brass("bomb", SkullLine);
export const Smartphone = brass("phone", SmartphoneLine);
export const Spade = brass("games", SpadeLine);
export const Sparkles = brass("new", SparklesLine);
export const Star = brass("star", StarLine);
export const Swords = brass("swords", SwordsLine);
export const Timer = brass("shotclock", TimerLine);
export const Trash2 = brass("bin", Trash2Line);
export const TrendingUp = brass("chart", TrendingUpLine);
export const Trophy = brass("trophy", TrophyLine);
export const Undo2 = brass("undo", Undo2Line);
export const User = brass("me", UserLine);
export const UserCircle = brass("me", UserCircleLine);
export const UserCog = brass("host", UserCogLine);
export const UserPlus = brass("guest", UserPlusLine);
export const UserRound = brass("me", UserRoundLine);
export const Users = brass("players", UsersLine);
export const Volume2 = brass("readout", Volume2Line);
export const Vote = brass("polls", VoteLine);
export const Wallet = brass("wallet", WalletLine);
export const Wrench = brass("fix", WrenchLine);
export const Bomb = brass("bomb", BombLine);
export const BarChart3 = brass("chart", BarChart3Line);
export const Palette = brass("look", PaletteLine);
export const CircleUser = brass("me", CircleUserLine);
export const Settings2 = brass("gear", Settings2Line);
export const MessageSquarePlus = brass("message", MessageSquarePlusLine);
export const Pin = brass("keep", PinLine);
