import {
  Stepper,
  Step,
  StepConnector,
  Box,
  Typography,
  ButtonBase,
  styled,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import MenuBookIcon from "@mui/icons-material/MenuBook";
import DoneIcon from "@mui/icons-material/Done";

const CustomConnector = styled(StepConnector)(({ theme }) => ({
  top: 50,
  left: "calc(-50% + 22px)",
  right: "calc(50% + 22px)",
  "& .MuiStepConnector-line": {
    borderColor: theme.palette.divider,
    borderTopWidth: 2,
    borderRadius: 2,
  },
}));

const CustomStep = styled(Step)(({ theme }) => ({
  minWidth: 140,
  flex: 1,
  textAlign: "center",
}));

/** onEditReadDateを渡すと、読了の日付を押して直せる。 */
export const ReadingTimeline = ({ reading, onEditReadDate }) => {
  const allSteps = [
    {
      label: "To Read",
      icon: <BookmarkBorderIcon />,
      date: reading.toReadDate,
      type: "NONE",
    },
    {
      label: "Reading",
      icon: <MenuBookIcon />,
      date: reading.readingDate,
      type: "DOING",
    },
    {
      label: "Completed",
      icon: <DoneIcon />,
      date: reading.readDate,
      type: "DONE",
    },
  ];

  const visibleSteps = allSteps.filter((step) => step.date);

  const activeStep = visibleSteps.findIndex(
    (step) => step.type === reading.statusType
  );

  return (
    <Box
      sx={{
        width: "100%",
        overflowX: "auto",
        px: 1,
        display: "flex",
        justifyContent: "center",
      }}
    >
      <Stepper
        alternativeLabel
        activeStep={activeStep}
        connector={<CustomConnector />}
        sx={{
          minHeight: 110,
          display: "flex",
          justifyContent:
            visibleSteps.length === 1 ? "center" : "space-between",
          width: visibleSteps.length === 1 ? "auto" : "100%",
        }}
      >
        {visibleSteps.map((step) => (
          <CustomStep key={step.label}>
            <Typography variant="body1" fontWeight={700} sx={{ mb: 1 }}>
              {step.label}
            </Typography>

            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: "50%",
                backgroundColor:
                  reading.statusType === step.type
                    ? "primary.main"
                    : "transparent",
                color:
                  reading.statusType === step.type
                    ? "primary.contrastText"
                    : "text.disabled",
                border: reading.statusType === step.type ? "none" : "1px solid",
                borderColor: "divider",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto",
                fontSize: 20,
                mb: 1,
              }}
            >
              {step.icon}
            </Box>

            <div className="font-soft text-xs text-zinc-600 dark:text-zinc-400">
              {step.type === "DONE" && onEditReadDate ? (
                <ButtonBase
                  onClick={onEditReadDate}
                  aria-label="読み終えた日を直す"
                  sx={{
                    font: "inherit",
                    gap: 0.5,
                    px: 0.5,
                    borderRadius: 1,
                    textDecoration: "underline",
                  }}
                >
                  {new Date(step.date).toLocaleDateString()}
                  <EditIcon sx={{ fontSize: 13 }} />
                </ButtonBase>
              ) : (
                new Date(step.date).toLocaleDateString()
              )}
            </div>
          </CustomStep>
        ))}
      </Stepper>
    </Box>
  );
};
