import React, { Component } from "react";
import {
  Collapse,
  Button,
  Form,
  Row,
  Col,
  Tabs,
  Tab,
  Alert,
} from "react-bootstrap";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faEye,
  faExternalLinkAlt,
  faSyncAlt,
  faImage,
  faTrashAlt,
  faPaperPlane,
  faPlus,
  faMinus,
  faStop,
} from "@fortawesome/free-solid-svg-icons";
import LoaderButton from "../../components/LoaderButton";
import { uploadData } from "aws-amplify/storage";
import ReactMarkdown from "react-markdown";
import Moment from "react-moment";
import { Helmet } from "react-helmet";
import { LinkContainer } from "react-router-bootstrap";
import TextareaAutosize from "react-autosize-textarea/lib";
import Skeleton, { SkeletonTheme } from "react-loading-skeleton";
import PromptWrapper from "../../components/PromptWrapper";
import * as inputSelectionLib from "../../libs/input-selection-lib";
import {
  API,
  parseFlexChordsId,
  parseYoutubeId,
  safeStringNullOrEmpty,
  slugify,
} from "../../libs/utils";
import EditorPanel from "./EditorPanel";
import ContentParser from "../ContentParser";
import Metronome from "../../components/Metronome";
import "./Editor.css";

const fieldParsers = {
  youtubeId: parseYoutubeId,
  flexChordsId: parseFlexChordsId,
};

export default class Editor extends Component {
  constructor(props) {
    super(props);

    this.chordsEditor = React.createRef();
    this.tabsEditor = React.createRef();
    this.fileUploader = React.createRef();
    this.autoWriteDraft = null;

    this.state = {
      isLoading: null,
      postId: null,
      title: null,
      song: null,
      album: null,
      lyrics: null,
      music: null,
      category: "MALAYALAM",
      image: null,
      scaleDetailsExpanded: false,
      preferencesExpanded: false,
      scale: null,
      tempo: null,
      timeSignature: null,
      capo: null,
      chordPreferences: [],
      content: null,
      leadTabs: null,
      youtubeId: null,
      flexChordsId: null,
      postType: "POST",
      authorName: null,
      userId: null,
      submitted: false,
      imageLoading: false,
      isAutoSaving: false,
      status: null,
      isApproving: false,
      isRejecting: false,
      reviewComment: null,
      addingComment: false,
      autoSaveTimestamp: null,
      inputUpdated: false,
      isChordControlsTrayMaximized: true,
      addUpdatedTag: true,
      disableUpdateTagCheckbox: false,
      metronomeStatus: null,
      metronomeStopSignal: 0,
    };
  }

  getFileName = (url) => {
    return url.substring(url.lastIndexOf("/") + 1);
  };

  insertAtCursor = (myValue, addNewLines, insertRef) => {
    var myField = insertRef.current;
    myField.focus();
    const contentState = insertRef.current.getAttribute("id");
    var contentValue = this.state[contentState] ? this.state[contentState] : "";
    var selection = inputSelectionLib.getInputSelection(myField);

    let tabs = `\ne|---------------------------------------------|`;
    tabs += `\nB|---------------------------------------------|`;
    tabs += `\nG|---------------------------------------------|`;
    tabs += `\nD|---------------------------------------------|`;
    tabs += `\nA|---------------------------------------------|`;
    tabs += `\nE|---------------------------------------------|\n`;

    let strumming = "D DU DUDU";

    let replacementText = "";

    if (myValue === "separator") {
      replacementText = `{${myValue}}`;
    } else {
      if (selection.start === selection.end) {
        replacementText = `{start_${myValue}}${
            myValue === "tab" ? tabs : myValue === "strumming" ? strumming : ""
          }{end_${myValue}}`;
      } else {
        replacementText = `{start_${myValue}}${
          addNewLines ? "\n" : ""
        }${contentValue.substring(selection.start, selection.end)}${
          addNewLines ? "\n" : ""
        }{end_${myValue}}`;
      }
    }

    myField.focus();
    myField.setSelectionRange(selection.start, selection.end);
    if (!document.execCommand("insertText", false, replacementText)) {
      contentValue =
        contentValue.substring(0, selection.start) +
        replacementText +
        contentValue.substring(selection.end, contentValue.length);

      this.setState({
        [contentState]: contentValue,
      });
    }
  };

  handleKeyDown = (event, insertRef) => {
    if ((event.metaKey || event.ctrlKey) && !this.props.isViewMode) {
      if (event.key === "b" || event.key === "B") {
        event.preventDefault();
        this.insertAtCursor("bold", false, insertRef);
      } else if (event.key === "i" || event.key === "I") {
        event.preventDefault();
        this.insertAtCursor("italic", false, insertRef);
      } else if (event.key === "h" || event.key === "H") {
        event.preventDefault();
        this.insertAtCursor("heading", false, insertRef);
      } else if (event.key === "Enter") {
        event.preventDefault();
        this.insertAtCursor("separator", false, insertRef);
      } else if (event.key === "k" || event.key === "K") {
        event.preventDefault();
        this.insertAtCursor("tab", true, insertRef);
      } else if ((event.key === "s" || event.key === "S") && event.shiftKey) {
        event.preventDefault();
        this.insertAtCursor("strumming", false, insertRef);
      }
    }
  };

  validateForm() {
    if (this.state.postType === "POST") {
      return (
        this.state.title !== null &&
        this.state.content !== null &&
        this.state.song !== null &&
        this.state.album !== null &&
        this.state.music !== null
      );
    } else {
      return this.state.title !== null && this.state.content !== null;
    }
  }

  anyDetailsEntered = () => {
    return (
      this.state.title !== null ||
      this.state.content !== null ||
      this.state.song !== null ||
      this.state.album !== null ||
      this.state.lyrics !== null ||
      this.state.music !== null
    );
  };

  handleChange = (event) => {
    const parse = fieldParsers[event.target.id];
    const value = parse ? parse(event.target.value) : event.target.value;

    this.setState({
      [event.target.id]: value,
      inputUpdated: true,
    });

    if (["song", "album"].indexOf(event.target.id) !== -1) {
      let { song, album } = this.state;

      if (event.target.id === "song") {
        song = event.target.value;
      } else {
        album = event.target.value;
      }

      let title =
        safeStringNullOrEmpty(song) + safeStringNullOrEmpty(album, " - ");

      this.setState({
        title: title,
      });
    }
  };

  handleAddPreferenceRow = () => {
    this.setState((prevState) => ({
      chordPreferences: [
        ...prevState.chordPreferences,
        { chord: "", voicing: "" },
      ],
      inputUpdated: true,
    }));
  };

  handleRemovePreferenceRow = (index) => {
    this.setState((prevState) => {
      const newPrefs = [...prevState.chordPreferences];
      newPrefs.splice(index, 1);
      return { chordPreferences: newPrefs, inputUpdated: true };
    });
  };

  handlePreferenceChange = (index, field, value) => {
    this.setState((prevState) => {
      const newPrefs = [...prevState.chordPreferences];
      newPrefs[index][field] = value;
      return { chordPreferences: newPrefs, inputUpdated: true };
    });
  };

  handlePreferencesClick = (e) => {
    e.preventDefault();
    this.setState((prevState) => ({
      preferencesExpanded: !prevState.preferencesExpanded,
    }));
  };

  preparePostObject = (addUserId) => {
    let { isAdmin, isEditMode } = this.props;

    let chordPreferencesMap = {};
    if (this.state.chordPreferences && this.state.chordPreferences.length > 0) {
      this.state.chordPreferences.forEach((pref) => {
        if (pref.chord && pref.chord.trim() !== "") {
          chordPreferencesMap[pref.chord.trim()] = pref.voicing
            ? pref.voicing.trim()
            : "";
        }
      });
    }

    let postObject = {
      title: this.state.title,
      postType: this.state.postType,
      song: this.state.song,
      album: this.state.album,
      singers: this.state.singers,
      lyrics: this.state.lyrics,
      music: this.state.music,
      category: this.state.postType === "PAGE" ? "PAGE" : this.state.category,
      image: this.state.image,
      scale: this.state.scale,
      tempo: this.state.tempo,
      timeSignature: this.state.timeSignature,
      capo: this.state.capo !== null && this.state.capo !== undefined && this.state.capo !== "" ? parseInt(this.state.capo, 10) : null,
      chordPreferences: chordPreferencesMap,
      content: this.state.content,
      leadTabs: this.state.leadTabs,
      youtubeId: this.state.youtubeId,
      flexChordsId: this.state.flexChordsId,
    };

    if (isAdmin && addUserId) {
      postObject.userId = this.state.userId;
    }

    if (isAdmin && isEditMode) {
      postObject.addUpdatedTag = this.state.addUpdatedTag;
    }

    return postObject;
  };

  handleDraft = async () => {
    this.autoWriteDraft = setInterval(async () => {
      let { inputUpdated, title, singers, lyrics, music, postType } =
        this.state;
      const autoSave =
        postType === "PAGE"
          ? inputUpdated && title
          : inputUpdated && title && singers && lyrics && music;

      if (autoSave) {
        this.setState({
          isAutoSaving: true,
          inputUpdated: false,
        });
        await this.writeDraft(this.preparePostObject());
        this.setState({
          isAutoSaving: false,
          autoSaveTimestamp: new Date(),
        });
      }
    }, 10000);
  };

  handleReviewComment = async (event) => {
    event.preventDefault();

    this.setState({ addingComment: true });

    try {
      await this.props.addReviewComment(this.state.reviewComment);
      this.props.history.push(this.props.reviewCommentRedirectUrl);
    } catch (e) {
      console.log(e);
      this.setState({ addingComment: false });
    }
  };

  handleSubmit = async (event, isReviewMode, approve) => {
    event.preventDefault();

    if (this.props.isAdmin) {
      if (isReviewMode) {
        if (approve) {
          this.setState({ isApproving: true });
          await this.props.createPost(this.preparePostObject(true));
        } else {
          this.setState({ isRejecting: true });
          await this.props.rejectPost();
        }
        this.props.history.push(this.props.reviewRedirectUrl);
      } else {
        this.setState({ isLoading: true, submitted: true });

        try {
          try {
            await this.deleteDraft(slugify(this.state.title));
          } catch (e) {
            console.log(e);
          }

          if (this.props.isEditMode && !this.props.isDraft) {
            await this.props.updatePost(this.preparePostObject());
            this.props.history.push(this.props.editRedirectUrl);
          } else {
            await this.props.createPost(this.preparePostObject());
            if (this.state.postType === "PAGE") {
              this.props.history.push(this.props.pageSubmitRedirectUrl);
            } else {
              this.props.history.push(this.props.postSubmitRedirectUrl);
            }
          }
        } catch (e) {
          console.log(e);
          this.setState({ isLoading: false });
        }
      }
    } else if (this.props.isContribution) {
      this.setState({ isLoading: true, submitted: true });

      try {
        try {
          await this.deleteDraft(slugify(this.state.title));
        } catch (e) {
          console.log(e);
        }

        if (this.props.isEditMode && !this.props.isDraft) {
          await this.props.updatePost(this.preparePostObject());
          this.props.history.push(this.props.editRedirectUrl);
        } else {
          await this.props.createPost(this.preparePostObject());
          this.props.history.push(this.props.postSubmitRedirectUrl);
        }
      } catch (e) {
        this.setState({ isLoading: false });
      }
    }
  };

  writeDraft(post) {
    return API.post("posts", "/drafts", {
      body: post,
    });
  }

  deleteDraft(postId) {
    return API.del("posts", `/drafts/${postId}`);
  }

  post() {
    const { isViewMode, isAdmin, isContribution, match } = this.props;

    if (isViewMode || (isAdmin && !isContribution)) {
      return API.get("posts", `/posts/${match.params.id}`);
    } else {
      return API.get("posts", `/contributions/${match.params.id}`);
    }
  }

  draft() {
    return API.get("posts", `/drafts/${this.props.match.params.id}`);
  }

  contribution() {
    return API.get("posts", `/contributions/${this.props.match.params.id}`);
  }

  componentWillUnmount() {
    if (this.autoWriteDraft) {
      clearInterval(this.autoWriteDraft);
    }
  }

  async componentDidMount() {
    let { isEditMode, isDraft, isReviewMode, isViewMode, isAdmin } = this.props;

    if (typeof Storage !== "undefined") {
      let localStorageItem = localStorage.getItem(
        "isChordControlsTrayMaximized",
      );

      if (localStorageItem !== null) {
        this.setState({
          isChordControlsTrayMaximized: localStorageItem === "true",
        });
      }
    }

    if (isEditMode || isReviewMode || isViewMode) {
      this.setState({
        isLoading: true,
      });

      try {
        let post;
        if (isDraft) {
          post = await this.draft();
        } else if (isReviewMode) {
          post = await this.contribution();
        } else {
          post = await this.post();
        }

        let chordPreferencesArray = [];
        if (post.chordPreferences) {
          chordPreferencesArray = Object.keys(post.chordPreferences).map(
            (key) => ({
              chord: key,
              voicing: post.chordPreferences[key],
            }),
          );
        }

        this.setState({
          postId: post.postId,
          title: post.title,
          song: post.song,
          album: post.album,
          singers: post.singers,
          lyrics: post.lyrics,
          music: post.music,
          category: post.category,
          image: post.image,
          scale: post.scale,
          tempo: post.tempo,
          timeSignature: post.timeSignature,
          capo: post.capo,
          chordPreferences: chordPreferencesArray, // Load into state
          content: post.content,
          leadTabs: post.leadTabs,
          youtubeId: post.youtubeId,
          flexChordsId: post.flexChordsId,
          status: post.status,
          postType: post.postType,
          authorName: post.authorName ? post.authorName : null,
          reviewComment: post.comment ? post.comment : null,
          userId: post.userId ? post.userId : null,
          autoSaveTimestamp: post.createdAt,
          isLoading: false,
        });

        if (post.scale || post.tempo || post.timeSignature || post.capo) {
          this.setState({
            scaleDetailsExpanded: true,
          });
        }

        if (chordPreferencesArray.length > 0) {
          this.setState({
            preferencesExpanded: true,
          });
        }

        if (isEditMode && isAdmin) {
          const timeNow = Date.now();

          if (timeNow - post.createdAt <= 1000 * 60 * 60 * 24 * 7) {
            this.setState({
              addUpdatedTag: false,
              disableUpdateTagCheckbox: true,
            });
          }
        }

        if (isDraft) {
          this.handleDraft();
        }
      } catch (e) {
        console.log(e);

        this.setState({
          isLoading: false,
        });
      }
    } else {
      this.handleDraft();
    }
  }

  renderPreviewPlaceholder = () => {
    return (
      <div className="preview-placeholder">
        <FontAwesomeIcon className="preview-icon" icon={faEye} />
        <p>Preview</p>
        <small>Start entering details to see live preview</small>
      </div>
    );
  };

  setIsChordControlsTrayMaximized = (value) => {
    this.setState({
      isChordControlsTrayMaximized: value,
    });

    if (typeof Storage !== "undefined") {
      localStorage.setItem("isChordControlsTrayMaximized", value.toString());
    }
  };

  renderPreviewContent = () => {
    if (this.state.postType === "PAGE") {
      return (
        <ReactMarkdown
          source={this.state.content}
          renderers={{
            table: (props) => {
              return (
                <table className="table table-striped">{props.children}</table>
              );
            },
          }}
        />
      );
    } else {
      const childProps = {
        ...this.props,
        post: this.preparePostObject(),
        isChordControlsTrayMaximized: this.state.isChordControlsTrayMaximized,
        setIsChordControlsTrayMaximized: this.setIsChordControlsTrayMaximized,
      };
      return (
        <div className="preview">
          <ContentParser {...childProps} />
        </div>
      );
    }
  };

  onImageUploadChange = async (e) => {
    const file = e.target.files[0];
    this.setState({
      imageLoading: true,
    });
    const result = await uploadData({
      path: `public/${slugify(this.state.title)}.jpg`,
      data: file,
    }).result;
    this.setState({
      image: `https://s3.ap-south-1.amazonaws.com/naadanchords-images/${result.path}`,
    });
  };

  resetImage = (e) => {
    e.preventDefault();

    if (window.confirm("Are you sure you want to remove the image?")) {
      var fileUploader = this.fileUploader.current;
      fileUploader.value = null;

      this.setState({
        image: null,
        imageLoading: false,
      });
    }
  };

  renderTitleInputs = () => {
    let { isContribution, isViewMode } = this.props;

    if (this.state.postType === "PAGE") {
      return (
        <div>
          <Form.Group controlId="title">
            <Form.Control
              autoComplete="off"
              type="text"
              placeholder="Title"
              onChange={this.handleChange}
              value={this.state.title}
            />
          </Form.Group>
        </div>
      );
    } else {
      return (
        <div>
          {this.props.isReviewMode ? (
            <Row>
              <Col>
                <Form.Group controlId="userId">
                  <small className="text-muted">
                    Submitted by <b>{this.state.authorName}</b>
                  </small>
                  <Form.Control
                    autoComplete="off"
                    type="text"
                    placeholder="Author"
                    onChange={this.handleChange}
                    value={this.state.userId ? this.state.userId : ""}
                  />
                </Form.Group>
              </Col>
            </Row>
          ) : null}
          <Row>
            <Col>
              <Form.Group controlId="song">
                <Form.Control
                  autoComplete="off"
                  type="text"
                  placeholder="Song"
                  onChange={this.handleChange}
                  value={this.state.song ? this.state.song : ""}
                  readOnly={isViewMode}
                />
              </Form.Group>
            </Col>
            <Col>
              <Form.Group controlId="album">
                <Form.Control
                  autoComplete="off"
                  type="text"
                  placeholder="Album"
                  onChange={this.handleChange}
                  value={this.state.album ? this.state.album : ""}
                  readOnly={isViewMode}
                />
              </Form.Group>
            </Col>
          </Row>
          <Row>
            <Col>
              <Form.Group controlId="singers">
                <Form.Control
                  autoComplete="off"
                  type="text"
                  placeholder="Singers"
                  onChange={this.handleChange}
                  value={this.state.singers ? this.state.singers : ""}
                  readOnly={isViewMode}
                />
              </Form.Group>
            </Col>
            <Col>
              <Form.Group controlId="lyrics">
                <Form.Control
                  autoComplete="off"
                  type="text"
                  placeholder="Lyrics"
                  onChange={this.handleChange}
                  value={this.state.lyrics ? this.state.lyrics : ""}
                  readOnly={isViewMode}
                />
              </Form.Group>
            </Col>
          </Row>
          <Row>
            <Col>
              <Form.Group controlId="music">
                <Form.Control
                  autoComplete="off"
                  type="text"
                  placeholder="Music"
                  onChange={this.handleChange}
                  value={this.state.music ? this.state.music : ""}
                  readOnly={isViewMode}
                />
              </Form.Group>
            </Col>
            <Col>
              {isContribution ? null : (
                <React.Fragment>
                  <Form.Group controlId="image">
                    <div
                      className={`image-uploader ${
                        this.state.image ? "d-none" : "d-block"
                      }`}
                    >
                      <Form.Control
                        type="file"
                        accept="image/jpg"
                        onChange={(e) => this.onImageUploadChange(e)}
                        className={`${
                          this.state.imageLoading ? "d-none" : "d-block"
                        }`}
                        ref={this.fileUploader}
                      />
                      <FontAwesomeIcon
                        icon={faSyncAlt}
                        className={`spinning ${
                          this.state.imageLoading ? "d-block" : "d-none"
                        }`}
                      />
                    </div>
                    <div
                      className={`image-viewer ${
                        this.state.image ? "d-block" : "d-none"
                      }`}
                    >
                      <a
                        href={this.state.image}
                        target="_blank"
                        className="text-primary image-link"
                        rel="noopener noreferrer"
                      >
                        <FontAwesomeIcon
                          icon={faImage}
                          className="mr-2 image-icon"
                        />
                        {this.state.image
                          ? this.getFileName(this.state.image)
                          : ""}
                      </a>
                      <a
                        className="edit text-primary"
                        href="#/"
                        onClick={this.resetImage}
                      >
                        <FontAwesomeIcon
                          icon={faTrashAlt}
                          className="text-danger"
                        />
                      </a>
                    </div>
                  </Form.Group>
                </React.Fragment>
              )}
            </Col>
          </Row>
          <Row>
            <Col>
              <Form.Group>
                <Form.Control
                  as="select"
                  id="category"
                  onChange={this.handleChange}
                  value={this.state.category ? this.state.category : ""}
                  readOnly={isViewMode}
                >
                  <option value="MALAYALAM">Malayalam</option>
                  <option value="TAMIL">Tamil</option>
                  <option value="TELUGU">Telugu</option>
                  <option value="HINDI">Hindi</option>
                </Form.Control>
              </Form.Group>
            </Col>
          </Row>
        </div>
      );
    }
  };

  handleScaleInputsClick = (e) => {
    let { scaleDetailsExpanded } = this.state;

    e.preventDefault();
    this.setState({
      scaleDetailsExpanded: !scaleDetailsExpanded,
    });
  };

  handleMetronomeTempoChange = (tempo) => {
    this.setState({
      tempo,
      inputUpdated: true,
    });
  };

  handleMetronomeTimeSignatureChange = (timeSignature) => {
    this.setState({
      timeSignature,
      inputUpdated: true,
    });
  };

  handleMetronomePlayingChange = (metronomeStatus) => {
    this.setState({ metronomeStatus });
  };

  handleStopMetronomeFromHeader = (e) => {
    e.preventDefault();
    e.stopPropagation();
    this.setState((prevState) => ({
      metronomeStopSignal: prevState.metronomeStopSignal + 1,
    }));
  };

  renderScaleInputs = () => {
    let { scaleDetailsExpanded, metronomeStatus, metronomeStopSignal } =
      this.state;
    let { isViewMode } = this.props;

    return (
      <Row>
        <Col>
          <div
            className={`editor-additional-details d-flex align-items-center justify-content-between flex-wrap bg-light border ${
              scaleDetailsExpanded ? "rounded-top" : "rounded"
            }`}
            style={{ cursor: "pointer" }}
            onClick={this.handleScaleInputsClick}
          >
            <a
              href="!#"
              className="text-dark"
              style={{ textDecoration: "none" }}
            >
              <React.Fragment>
                <small>
                  <FontAwesomeIcon
                    className="mr-2 text-primary"
                    icon={scaleDetailsExpanded ? faMinus : faPlus}
                  />
                </small>
                Additional Details{" "}
                <small className="text-muted">
                  {" "}
                  - Key, Tempo, Time Signature &amp; Metronome
                </small>
              </React.Fragment>
            </a>
            {!scaleDetailsExpanded && metronomeStatus ? (
              <span className="metronome-header-status">
                <span className="metronome-header-dot" aria-hidden="true" />
                <span>
                  {metronomeStatus.bpm} bpm · {metronomeStatus.timeSignature}
                </span>
                <button
                  type="button"
                  className="metronome-header-stop"
                  onClick={this.handleStopMetronomeFromHeader}
                  aria-label="Stop metronome"
                  title="Stop metronome"
                >
                  <FontAwesomeIcon icon={faStop} />
                </button>
              </span>
            ) : null}
          </div>
          <Collapse in={scaleDetailsExpanded}>
            <div className="py-3 px-3 border border-top-0 rounded-bottom">
              <Row>
                <Col>
                  <Form.Group controlId="scale">
                    <Form.Control
                      autoComplete="off"
                      type="text"
                      placeholder="Key"
                      onChange={this.handleChange}
                      value={this.state.scale ? this.state.scale : ""}
                      readOnly={isViewMode}
                    />
                  </Form.Group>
                </Col>
                <Col>
                  <Form.Group controlId="capo">
                    <Form.Control
                      autoComplete="off"
                      type="number"
                      min="0"
                      max="12"
                      placeholder="Capo Fret (e.g. 3)"
                      onChange={this.handleChange}
                      value={
                        this.state.capo !== null && this.state.capo !== undefined ? this.state.capo : ""
                      }
                      readOnly={isViewMode}
                    />
                  </Form.Group>
                </Col>
              </Row>
              <Row>
                <Col>
                  <Form.Group controlId="tempo">
                    <Form.Control
                      autoComplete="off"
                      type="text"
                      placeholder="Tempo (bpm)"
                      onChange={this.handleChange}
                      value={this.state.tempo ? this.state.tempo : ""}
                      readOnly={isViewMode}
                    />
                  </Form.Group>
                </Col>
                <Col>
                  <Form.Group controlId="timeSignature">
                    <Form.Control
                      autoComplete="off"
                      type="text"
                      placeholder="Time Signature"
                      onChange={this.handleChange}
                      value={
                        this.state.timeSignature ? this.state.timeSignature : ""
                      }
                      readOnly={isViewMode}
                    />
                  </Form.Group>
                </Col>
              </Row>
              <Metronome
                tempo={this.state.tempo}
                timeSignature={this.state.timeSignature}
                readOnly={isViewMode}
                onTempoChange={this.handleMetronomeTempoChange}
                onTimeSignatureChange={this.handleMetronomeTimeSignatureChange}
                onPlayingChange={this.handleMetronomePlayingChange}
                stopSignal={metronomeStopSignal}
              />
            </div>
          </Collapse>
        </Col>
      </Row>
    );
  };

  renderChordPreferencesInputs = () => {
    let { preferencesExpanded, chordPreferences } = this.state;
    let { isViewMode } = this.props;

    return (
      <Row className="mt-2">
        <Col>
          <div
            className={`editor-additional-details chord-preferences bg-light border ${
              preferencesExpanded ? "rounded-top" : "rounded"
            }`}
            style={{ cursor: "pointer" }}
            onClick={this.handlePreferencesClick}
          >
            <a
              href="!#"
              className="text-dark"
              style={{ textDecoration: "none" }}
            >
              <React.Fragment>
                <small>
                  <FontAwesomeIcon
                    className="mr-2 text-primary"
                    icon={preferencesExpanded ? faMinus : faPlus}
                  />
                </small>
                Chord Preferences
                <small className="text-muted">
                  {" "}
                  - Prioritize specific chord voicings
                </small>
              </React.Fragment>
            </a>
          </div>
          <Collapse in={preferencesExpanded}>
            <div className="py-3 px-3 border border-top-0 rounded-bottom">
              {chordPreferences.map((pref, index) => (
                <Row key={index} className="mb-3">
                  <Col>
                    <Form.Control
                      type="text"
                      placeholder="Chord (e.g. E5)"
                      value={pref.chord}
                      onChange={(e) =>
                        this.handlePreferenceChange(
                          index,
                          "chord",
                          e.target.value,
                        )
                      }
                      readOnly={isViewMode}
                    />
                  </Col>
                  <Col>
                    <Form.Control
                      type="text"
                      placeholder="Voicing (e.g. 079900)"
                      value={pref.voicing}
                      onChange={(e) =>
                        this.handlePreferenceChange(
                          index,
                          "voicing",
                          e.target.value,
                        )
                      }
                      readOnly={isViewMode}
                    />
                  </Col>
                  <Col
                    xs={2}
                    className="d-flex align-items-center delete-voicing"
                  >
                    {!isViewMode && (
                      <Button
                        variant="link"
                        className="text-danger p-0"
                        onClick={() => this.handleRemovePreferenceRow(index)}
                      >
                        <FontAwesomeIcon icon={faTrashAlt} />
                      </Button>
                    )}
                  </Col>
                </Row>
              ))}
              {!isViewMode && (
                <Button
                  variant="secondary"
                  className="mt-0"
                  size="sm"
                  onClick={this.handleAddPreferenceRow}
                >
                  <FontAwesomeIcon icon={faPlus} className="mr-2" />
                  Add Preference
                </Button>
              )}
            </div>
          </Collapse>
        </Col>
      </Row>
    );
  };

  renderContentInputs = () => {
    if (this.state.postType === "PAGE") {
      return (
        <div>
          <TextareaAutosize
            placeholder="Post content"
            onChange={this.handleChange}
            value={this.state.content ? this.state.content : ""}
            id="content"
            className={`content-textarea form-control page`}
            style={{ minHeight: 250 }}
          />
        </div>
      );
    } else {
      let { isViewMode, isAdmin } = this.props;
      return (
        <Tabs defaultActiveKey="chords">
          <Tab eventKey="chords" title="CHORDS">
            <div className="editor-panel-container mt-3">
              <EditorPanel
                insertAtCursor={this.insertAtCursor}
                insertRef={this.chordsEditor}
                readOnly={isViewMode}
                {...this.props}
              />
              <TextareaAutosize
                ref={this.chordsEditor}
                placeholder="Post content"
                onChange={this.handleChange}
                onKeyDown={(e) => this.handleKeyDown(e, this.chordsEditor)}
                value={this.state.content ? this.state.content : ""}
                id="content"
                className={`content-textarea form-control post`}
                style={{ minHeight: 250 }}
                readOnly={isViewMode}
              />
            </div>
          </Tab>
          <Tab eventKey="tabs" title="LEAD TABS">
            <div className="editor-panel-container mt-3">
              <EditorPanel
                insertAtCursor={this.insertAtCursor}
                insertRef={this.tabsEditor}
                readOnly={isViewMode}
              />
              <TextareaAutosize
                ref={this.tabsEditor}
                placeholder="Lead tabs (Optional)"
                onChange={this.handleChange}
                onKeyDown={(e) => this.handleKeyDown(e, this.tabsEditor)}
                value={this.state.leadTabs ? this.state.leadTabs : ""}
                id="leadTabs"
                className={`form-control post`}
                style={{ minHeight: 250 }}
                readOnly={isViewMode}
              />
            </div>
          </Tab>
          <Tab eventKey="video" title="VIDEO">
            <div className="mt-3 mb-5">
              <Form.Control
                autoComplete="off"
                type="text"
                id="youtubeId"
                placeholder="YouTube video ID or URL  (Optional)"
                onChange={this.handleChange}
                value={this.state.youtubeId ? this.state.youtubeId : ""}
                readOnly={isViewMode}
              />
              {isAdmin && (
                <Form.Control
                  autoComplete="off"
                  type="text"
                  id="flexChordsId"
                  className="mt-3"
                  placeholder="FlexChords song URL or video ID  (Optional)"
                  onChange={this.handleChange}
                  value={this.state.flexChordsId || ""}
                  readOnly={isViewMode}
                />
              )}
            </div>
          </Tab>
        </Tabs>
      );
    }
  };

  cancelPost = (e) => {
    e.preventDefault();
    this.props.history.goBack();
  };

  renderReviewCommentInput(isReviewMode) {
    if (isReviewMode) {
      return (
        <React.Fragment>
          <small className="text-muted">Comment from Admin</small>
          <TextareaAutosize
            style={{ minHeight: 58 }}
            placeholder="Add review comment"
            onChange={this.handleChange}
            value={this.state.reviewComment ? this.state.reviewComment : ""}
            id="reviewComment"
            className={`form-control review-comment mb-3`}
          />
          {this.state.reviewComment ? (
            <LoaderButton
              variant="primary"
              className="review-comment-submit"
              type="submit"
              isLoading={this.state.addingComment}
              text={
                <React.Fragment>
                  Comment{" "}
                  <FontAwesomeIcon icon={faPaperPlane} className="ml-2" />
                </React.Fragment>
              }
              loadingText="Sending…"
            />
          ) : null}
        </React.Fragment>
      );
    }
  }

  renderEditor() {
    let {
      isAdmin,
      isContribution,
      isEditMode,
      isReviewMode,
      isViewMode,
      isDraft,
      theme,
    } = this.props;

    if (
      (isEditMode || isReviewMode || isViewMode) &&
      this.state.isLoading &&
      !this.state.submitted
    ) {
      return (
        <Row>
          <Col>
            <SkeletonTheme
              color={theme.backgroundHighlight}
              highlightColor={theme.body}
            >
              <Skeleton count={10} />
            </SkeletonTheme>
          </Col>
        </Row>
      );
    }

    return (
      <React.Fragment>
        {isAdmin && isReviewMode ? (
          <React.Fragment>
            <Form onSubmit={this.handleReviewComment}>
              <Row>
                <Col xs={12} md={6}>
                  {this.renderReviewCommentInput(isReviewMode)}
                </Col>
                <Col xs={12} md={6}>
                  {this.props.isReviewMode && this.state.reviewComment ? (
                    <Alert variant="warning">
                      <Alert.Heading>Comment from Admin</Alert.Heading>
                      {this.state.reviewComment}
                    </Alert>
                  ) : null}
                </Col>
              </Row>
            </Form>
            <hr />
          </React.Fragment>
        ) : null}
        <Form onSubmit={this.handleSubmit}>
          <Row>
            <Col>
              {isContribution &&
              this.state.reviewComment &&
              this.state.status === "NEEDS_REVISION" ? (
                <React.Fragment>
                  <Alert variant="warning">
                    <Alert.Heading>Comment from Admin</Alert.Heading>
                    {this.state.reviewComment}
                  </Alert>
                  <hr />
                </React.Fragment>
              ) : null}
            </Col>
          </Row>
          <Row>
            <Col xs={12} md={6}>
              {(isAdmin && isReviewMode) || isContribution ? null : (
                <Form.Group>
                  <Form.Control
                    as="select"
                    id="postType"
                    onChange={this.handleChange}
                    value={this.state.postType ? this.state.postType : ""}
                  >
                    <option value="POST">Post</option>
                    <option value="PAGE">Page</option>
                  </Form.Control>
                </Form.Group>
              )}

              {this.renderTitleInputs()}
              {this.state.postType === "POST" ? (
                <React.Fragment>
                  {this.renderScaleInputs()}
                  {this.renderChordPreferencesInputs()}
                </React.Fragment>
              ) : null}
              {this.renderContentInputs()}

              {isAdmin && isEditMode && !isDraft && !isContribution ? (
                <div className="editor-additional-details bg-light border rounded mb-4">
                  <Form.Check
                    type="checkbox"
                    className="checkbox"
                    disabled={this.state.disableUpdateTagCheckbox}
                    onChange={() =>
                      this.setState({
                        addUpdatedTag: !this.state.addUpdatedTag,
                      })
                    }
                    checked={this.state.addUpdatedTag}
                    label={
                      <span className="ml-2">Add updated tag to post</span>
                    }
                  />
                </div>
              ) : null}

              {isAdmin && isReviewMode ? (
                <span className="review-submit-container d-inline-block">
                  <LoaderButton
                    variant="success"
                    className="review-submit"
                    onClick={(e) => this.handleSubmit(e, isReviewMode, true)}
                    isLoading={this.state.isApproving}
                    text="Approve"
                    loadingText="Approving…"
                  />
                  <LoaderButton
                    variant="danger"
                    className="review-submit ml-2"
                    onClick={(e) => this.handleSubmit(e, isReviewMode, false)}
                    isLoading={this.state.isRejecting}
                    text="Reject"
                    loadingText="Rejecting…"
                  />
                </span>
              ) : isContribution && isViewMode ? null : (
                <LoaderButton
                  variant="primary"
                  className="post-submit"
                  disabled={!this.validateForm()}
                  type="submit"
                  isLoading={this.state.isLoading}
                  text={this.props.submitButton.text}
                  loadingText={this.props.submitButton.loadingText}
                />
              )}

              <a
                href="#/"
                className={`text-primary pt-1 ${isViewMode ? "" : "ml-3"}`}
                onClick={this.cancelPost}
              >
                Cancel
              </a>

              <div className="auto-save float-right">
                <span
                  className={`float-right ${
                    this.state.isAutoSaving ||
                    this.state.autoSaveTimestamp === null
                      ? "d-none"
                      : ""
                  }`}
                >
                  Saved <Moment fromNow>{this.state.autoSaveTimestamp}</Moment>
                </span>
                <span
                  className={`auto-saving float-right ${
                    this.state.isAutoSaving ? "" : "d-none"
                  }`}
                >
                  <FontAwesomeIcon
                    icon={faSyncAlt}
                    className="float-left auto-saving-icon spinning"
                  />
                  <span className={`float-right`}>Saving…</span>
                </span>
              </div>
            </Col>
            <Col xs={12} md={6}>
              <div className="preview-pane">
                <h2 className="title">{this.state.title}</h2>
                {this.state.title ? <hr /> : ""}
                {this.state.title
                  ? this.renderPreviewContent()
                  : this.renderPreviewPlaceholder()}
              </div>
            </Col>
          </Row>
        </Form>
      </React.Fragment>
    );
  }

  renderSEOTags() {
    return (
      <Helmet>
        <title>{this.props.seo.title}</title>
        <meta name="description" content={this.props.seo.description} />
        <meta name="twitter:card" content={this.props.seo.twitterSummary} />
        <meta property="og:title" content={this.props.seo.title} />
        <meta property="og:description" content={this.props.seo.description} />
      </Helmet>
    );
  }

  render() {
    let {
      isContribution,
      dashboardName,
      dashboardLink,
      isReviewMode,
      isViewMode,
      pageTitle,
      helpContent,
    } = this.props;

    return (
      <div className="container Editor">
        {this.renderSEOTags()}
        <PromptWrapper
          when={
            this.anyDetailsEntered() &&
            !this.state.submitted &&
            !isReviewMode &&
            !isViewMode
          }
          message="Are you sure? Any unsaved changes will be lost"
        />
        <div className="header border-bottom">
          <h1 className="float-left">
            <LinkContainer exact to={dashboardLink}>
              <a href="#/" className="text-primary">
                {dashboardName}
              </a>
            </LinkContainer>
            <span>
              {" "}
              <small>&raquo;</small> {pageTitle}
            </span>
          </h1>
          {isViewMode ? (
            <Button
              href={`/${this.state.postId}`}
              target="_blank"
              variant="primary"
              className="float-right"
            >
              Open Song{" "}
              <span>
                <FontAwesomeIcon icon={faExternalLinkAlt} />
              </span>
            </Button>
          ) : null}
        </div>
        {isContribution ? helpContent : null}
        {this.renderEditor()}
      </div>
    );
  }
}
