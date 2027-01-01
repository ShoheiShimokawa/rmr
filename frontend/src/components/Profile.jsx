import { getProfile } from "../api/account";
import {
  useFollowers,
  useFollows,
  useFollowMutation,
  useUnfollowMutation,
} from "../hooks/useFollow";
import SettingsIcon from "@mui/icons-material/Settings";
import { useNotify } from "../hooks/NotifyProvider";
import { CustomDialog } from "../ui/CustomDialog";
import { Follower } from "../components/Follower";
import { Follow } from "../components/Follow";
import { ProfileChange } from "./ProfileChange";
import { ContributionMap } from "./ContributionMap";
import { motion } from "framer-motion";
import {
  Avatar,
  IconButton,
  Tooltip,
} from "@mui/material";
import { useContext, useMemo, useState } from "react";
import UserContext from "./UserProvider";
import { useRequireLogin } from "../hooks/useRequireLogin";
import XIcon from "@mui/icons-material/X";
import FacebookIcon from "@mui/icons-material/Facebook";
import LinkIcon from "@mui/icons-material/Link";
import { PrimaryButton } from "../ui/PrimaryButton";
import { SOFT_BUTTON } from "../ui/softButton";

export const Profile = ({ account, onAccountChange, extraAction }) => {
  const userId = account.userId;
  const { user, setUser } = useContext(UserContext);
  const [open, setOpen] = useState(false);
  const [showFollow, setShowFollow] = useState(false);
  const [showFollower, setShowFollower] = useState(false);
  const { notify } = useNotify();
  const { isLoggedIn, LoginDialog, showLoginDialog } = useRequireLogin();

  const { data: followers = [] } = useFollowers(userId);
  const { data: follows = [] } = useFollows(userId);
  const followMutation = useFollowMutation();
  const unfollowMutation = useUnfollowMutation();

  const followed = useMemo(
    () => user && followers.find((f) => f.follower.userId === user.userId),
    [followers, user]
  );
  const isFollowed = !!followed;

  const handleFollow = async (selectedUserId) => {
    try {
      if (!isLoggedIn()) return;
      await followMutation.mutateAsync({
        targetUserId: selectedUserId,
        currentUserId: user.userId,
        currentUser: user,
      });
      notify("You Followed.", "Success");
    } catch (error) {
      notify("You've already followed", "error");
    }
  };
  const handleCancelFollow = async (selectedFollowId) => {
    if (!isLoggedIn()) return;
    try {
      await unfollowMutation.mutateAsync({
        id: selectedFollowId,
        targetUserId: account.userId,
        currentUserId: user.userId,
      });
    } catch (error) {
      notify("Failed.", "error");
    }
  };

  const handleChangeOpen = () => {
    setOpen(true);
  };

  const handleChangeClose = () => {
    setOpen(false);
  };

  const handleSelectFollow = () => {
    setShowFollow(true);
  };
  const handleCloseFollow = () => {
    setShowFollow(false);
  };
  const handleSelectFollower = () => {
    setShowFollower(true);
  };
  const handleCloseFollower = () => {
    setShowFollower(false);
  };
  const handleGetProfile = async () => {
    const result = await getProfile(user && user.userId);
    result.data && setUser(result.data);
    handleChangeClose();
  };

  // 編集のあとは読み直す。ハンドルを変えても追えるように、ユーザIDで取得する
  const reload = async () => {
    try {
      const result = await getProfile(userId);
      onAccountChange(result.data);
    } catch (error) {
      notify("Failed to load. Please try later.", "error");
    }
  };

  return (
    <div>
      {account && (
        <>
          {showLoginDialog && <LoginDialog />}
          <CustomDialog
            open={open}
            title="Profile setting"
            onClose={handleChangeClose}
          >
            <ProfileChange
              account={user}
              update={() => {
                handleGetProfile();
                reload();
              }}
            />
          </CustomDialog>
          <CustomDialog
            open={showFollow}
            title="Follows"
            onClose={handleCloseFollow}
            width="500px"
          >
            <Follow followerId={account && account.userId} />
          </CustomDialog>
          <CustomDialog
            open={showFollower}
            title="Followers"
            onClose={handleCloseFollower}
          >
            <Follower userId={userId && userId} />
          </CustomDialog>
          <div className="flex items-center gap-4">
            <Avatar src={account.picture} sx={{ width: 72, height: 72 }} />
            <div className="min-w-0 font-soft">
              <div className="text-[22px] leading-7 font-bold break-words">
                {account.name}
              </div>
              <div className="text-[13px] leading-5 text-zinc-500 dark:text-zinc-400">
                <div className="break-all">@{account.handle}</div>
                <div className="flex gap-3">
                  <motion.div whileTap={{ scale: 0.95 }}>
                    <div
                      className="cursor-pointer py-3 -my-3 hover:underline"
                      onClick={handleSelectFollow}
                    >
                      {follows.length} follows
                    </div>
                  </motion.div>
                  <motion.div whileTap={{ scale: 0.95 }}>
                    <div
                      className="cursor-pointer py-3 -my-3 hover:underline"
                      onClick={handleSelectFollower}
                    >
                      {followers.length} followers
                    </div>
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
          {account.description && (
            <div className="mt-4 font-soft text-[15px] leading-relaxed break-words">
              {account.description}
            </div>
          )}
          <div className="flex flex-wrap gap-2 mt-4">
            <motion.div whileTap={{ scale: 0.95 }}>
              {user && userId === user.userId ? (
                <button
                  type="button"
                  className={SOFT_BUTTON}
                  onClick={handleChangeOpen}
                >
                  <SettingsIcon sx={{ fontSize: 20 }} />
                  Edit
                </button>
              ) : !isFollowed ? (
                <PrimaryButton
                  disableElevation
                  sx={{
                    height: 44,
                    px: 3,
                    borderRadius: 9999,
                    fontFamily: "'Nunito sans'",
                  }}
                  onClick={() => handleFollow(account.userId)}
                  disabled={followMutation.isPending}
                >
                  Follow
                </PrimaryButton>
              ) : (
                <button
                  type="button"
                  className={SOFT_BUTTON}
                  onClick={() => handleCancelFollow(followed && followed.id)}
                  disabled={unfollowMutation.isPending}
                >
                  Followed
                </button>
              )}
            </motion.div>
            {extraAction}
          </div>
          {(account.x || account.facebook || account.link) && (
            <div className="-ml-3 mt-2 flex">
              {account.x && (
                <Tooltip title={`@${account.x}`} arrow>
                  <IconButton
                    component="a"
                    href={`https://x.com/${account.x}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    color="inherit"
                  >
                    <XIcon sx={{ fontSize: "20px", color: "text.disabled" }} />
                  </IconButton>
                </Tooltip>
              )}
              {account.facebook && (
                <Tooltip title={`${account.facebook}`} arrow>
                  <IconButton
                    component="a"
                    href={`https://www.facebook.com/${account.facebook}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    color="inherit"
                  >
                    <FacebookIcon
                      sx={{ fontSize: "20px", color: "text.disabled" }}
                    />
                  </IconButton>
                </Tooltip>
              )}
              {account.link && (
                <Tooltip title={`${account.link}`} arrow>
                  <IconButton
                    component="a"
                    href={`${account.link}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    color="inherit"
                  >
                    <LinkIcon sx={{ fontSize: "20px", color: "text.disabled" }} />
                  </IconButton>
                </Tooltip>
              )}
            </div>
          )}
          {/* 月の文字の上にある3pxの空きを含めて、上の間隔を約32pxにする */}
          <div className="w-full overflow-x-auto overflow-y-hidden mt-7 mb-8">
            <div className="min-w-[600px]">
              <ContributionMap userId={userId && userId} />
            </div>
          </div>
        </>
      )}
    </div>
  );
};
