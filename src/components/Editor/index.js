import countWords from '@iarna/word-count';
import PropTypes from 'prop-types';
import React from 'react';
import { FormattedRelative } from 'react-intl';
import { connect } from 'react-redux';
import { Prompt } from 'react-router-dom';
import getCaretCoordinates from 'textarea-caret';
import Turndown from 'turndown';

import compileMarkdown from '../../compile-markdown';
import { media } from '../../types';
import { cleanConvertedMarkdown, isWordContent } from '../../util';
import Button from '../Button';
import DropUpload from '../DropUpload';
import MessageContent from '../Message/Content';
import Shortcuts from '../Shortcuts';

import EmojiCompletion from './EmojiCompletion';
import MentionCompletion from './MentionCompletion';

const apply = ( selection, start, end ) => {
	return selection.length ? start + selection + end : start;
};

const URL_REGEX = /^https?:\/\/\S+$/i;
const isAbsoluteUrl = text => URL_REGEX.test( text );

const BUTTONS = {
	bold: {
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="0" fill="none" width="20" height="20"/><g><path d="M6 4v13h4.54c1.37 0 2.46-.33 3.26-1 .8-.66 1.2-1.58 1.2-2.77 0-.84-.17-1.51-.51-2.01s-.9-.85-1.67-1.03v-.09c.57-.1 1.02-.4 1.36-.9s.51-1.13.51-1.91c0-1.14-.39-1.98-1.17-2.5C12.75 4.26 11.5 4 9.78 4H6zm2.57 5.15V6.26h1.36c.73 0 1.27.11 1.61.32.34.22.51.58.51 1.07 0 .54-.16.92-.47 1.15s-.82.35-1.51.35h-1.5zm0 2.19h1.6c1.44 0 2.16.53 2.16 1.61 0 .6-.17 1.05-.51 1.34s-.86.43-1.57.43H8.57v-3.38z"/></g></svg>',
		title: 'Add bold text',
		key: 'mod+b',
		apply: text => apply( text, '**', '**' ),
	},
	italic: {
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="0" fill="none" width="20" height="20"/><g><path d="M14.78 6h-2.13l-2.8 9h2.12l-.62 2H4.6l.62-2h2.14l2.8-9H8.03l.62-2h6.75z"/></g></svg>',
		title: 'Add italic text',
		key: 'mod+i',
		apply: text => apply( text, '*', '*' ),
	},
	link: {
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="0" fill="none" width="20" height="20"/><g><path d="M17.74 2.76c1.68 1.69 1.68 4.41 0 6.1l-1.53 1.52c-1.12 1.12-2.7 1.47-4.14 1.09l2.62-2.61.76-.77.76-.76c.84-.84.84-2.2 0-3.04-.84-.85-2.2-.85-3.04 0l-.77.76-3.38 3.38c-.37-1.44-.02-3.02 1.1-4.14l1.52-1.53c1.69-1.68 4.42-1.68 6.1 0zM8.59 13.43l5.34-5.34c.42-.42.42-1.1 0-1.52-.44-.43-1.13-.39-1.53 0l-5.33 5.34c-.42.42-.42 1.1 0 1.52.44.43 1.13.39 1.52 0zm-.76 2.29l4.14-4.15c.38 1.44.03 3.02-1.09 4.14l-1.52 1.53c-1.69 1.68-4.41 1.68-6.1 0-1.68-1.68-1.68-4.42 0-6.1l1.53-1.52c1.12-1.12 2.7-1.47 4.14-1.1l-4.14 4.15c-.85.84-.85 2.2 0 3.05.84.84 2.2.84 3.04 0z"/></g></svg>',
		title: 'Add link',
		apply: text => `[${ text || 'Text' }](https://)`,
	},
	sep1: { separator: true },
	quote: {
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="0" fill="none" width="20" height="20"/><g><path d="M9.49 13.22c0-.74-.2-1.38-.61-1.9-.62-.78-1.83-.88-2.53-.72-.29-1.65 1.11-3.75 2.92-4.65L7.88 4c-2.73 1.3-5.42 4.28-4.96 8.05C3.21 14.43 4.59 16 6.54 16c.85 0 1.56-.25 2.12-.75s.83-1.18.83-2.03zm8.05 0c0-.74-.2-1.38-.61-1.9-.63-.78-1.83-.88-2.53-.72-.29-1.65 1.11-3.75 2.92-4.65L15.93 4c-2.73 1.3-5.41 4.28-4.95 8.05.29 2.38 1.66 3.95 3.61 3.95.85 0 1.56-.25 2.12-.75s.83-1.18.83-2.03z"/></g></svg>',
		title: 'Add blockquote',
		apply: text => apply( text, '>', '\n' ),
	},
	code: {
		icon: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="0" fill="none" width="20" height="20"/><g><path d="M9 6l-4 4 4 4-1 2-6-6 6-6zm2 8l4-4-4-4 1-2 6 6-6 6z"/></g></svg>',
		title: 'Add code',
		apply: text =>
			( text.indexOf( '\n' ) > 0 ? apply( text, '```\n', '\n```\n' ) : apply( text, '`', '`' ) ),
	},
};

const navigateWarning = 'You have unsaved content. Are you sure you want to leave? Your content will not be saved.';

const completions = {
	'@': MentionCompletion,
	':': EmojiCompletion,
};

const Preview = props => {
	const compiled = compileMarkdown( props.children );
	return (
		<div className="bg-white border-2 border-[#d9d9d9] p-4 mb-[1.66667rem]">
			<MessageContent html={ compiled } />
		</div>
	);
};
Preview.propTypes = { children: PropTypes.string.isRequired };

const Tab = ( { checked, title, value, onSelect } ) => (
	<li>
		<label className="cursor-pointer">
			<input
				className="hidden peer"
				checked={ checked }
				name="Editor-mode"
				type="radio"
				value={ value }
				onChange={ e => onSelect( e.target.value ) }
			/>
			<span
				className="inline-block text-sm font-medium normal-case py-2 px-3 border border-transparent border-b-0 rounded-t peer-checked:bg-white peer-checked:border-[#d9d9d9] peer-checked:text-hm-vibrant-blue"
			>
				{ title }
			</span>
		</label>
	</li>
);

const EditorButton = ( { icon, title, onSelect } ) => (
	<button
		className="group bg-transparent border-none font-[inherit] cursor-pointer p-1 -my-1 outline-hidden hover:text-[#00a0d2] focus:text-[#00a0d2]"
		onClick={ onSelect }
		title={ title }
		type="button"
	>
		<span
			className="block w-4 h-4 opacity-50 group-hover:opacity-100 group-focus:opacity-100"
			dangerouslySetInnerHTML={ { __html: icon } }
		/>
		<span className="screen-reader-text">{ title }</span>
	</button>
);

class Editor extends React.PureComponent {
	constructor( props ) {
		super( props );

		this.state = {
			content: props.initialValue,
			completion: null,
			count: countWords( props.initialValue ),
			hasFocus: false,
			height: null,
			isPublishing: false,
			mode: 'edit',
			uploading: [],
		};
		this.textarea = null;
	}

	componentDidMount() {
		window.addEventListener( 'beforeunload', this.warnBeforeLeaving );
	}

	componentWillUnmount() {
		window.removeEventListener( 'beforeunload', this.warnBeforeLeaving );
	}

	hasChanges = () => (
		this.state.content !== this.props.initialValue ||
		this.props.title !== this.props.initialTitle
	);

	warnBeforeLeaving = e => {
		if ( this.state.isPublishing || this.props.isSubmitting ) {
			return;
		}

		if ( ! this.hasChanges() ) {
			return;
		}

		e.returnValue = navigateWarning;
		return navigateWarning;
	}

	componentDidUpdate( prevProps ) {
		if ( this.state.isPublishing && prevProps.isSubmitting && ! this.props.isSubmitting ) {
			window.addEventListener( 'beforeunload', this.warnBeforeLeaving );
			this.setState( { isPublishing: false } );
		}

		if ( ! this.textarea ) {
			return;
		}

		// Recalculate height of the textarea, and grow to match content.
		const height = this.textarea.offsetHeight;
		const desired = this.textarea.scrollHeight;

		if ( desired > height ) {
			this.setState( { height: desired } );
		}

		this.setState( state => {
			const count = countWords( state.content );

			return { count };
		} );
	}

	updateTextarea( ref ) {
		if ( ref === this.textarea ) {
			return;
		}

		this.textarea = ref;
	}

	onKeyDown( e ) {
		const { key, target } = e;
		if ( ! completions[ key ] ) {
			if ( e.metaKey && e.key === 'Enter' ) {
				this.onSubmit( e );
				return false;
			}

			return;
		}

		// Only trigger if preceeded by whitespace.
		const shouldTrigger = !! target.value.substring( 0, target.selectionEnd ).match( /(^|\s)$/ );
		if ( ! shouldTrigger ) {
			return;
		}

		const coords = getCaretCoordinates( target, target.selectionEnd );
		const completion = {
			key,
			coords: {
				top: coords.top - target.scrollTop,
				left: coords.left - target.scrollLeft,
			},
			start: target.selectionEnd,
		};
		this.setState( { completion } );
	}

	onKeyUp( e ) {
		const { target } = e;
		const { completion } = this.state;

		// Is a completion open?
		if ( ! completion ) {
			return;
		}

		if ( target.selectionEnd === this.state.completion.start ) {
			// Outside completion, close it.
			this.setState( { completion: null } );
		} else {
			this.setState( {
				completion: {
					...this.state.completion,
					end: target.selectionEnd,
				},
			} );
		}
	}

	onPaste = e => {
		const html = e.clipboardData.getData( 'text/html' );
		if ( ! html || ! isWordContent( html ) ) {
			const text = e.clipboardData.getData( 'text/plain' );
			if ( isAbsoluteUrl( text ) ) {
				e.preventDefault();
				this.onPasteLink( text );
				return;
			}

			// Use default browser handling.
			return;
		}

		e.preventDefault();

		// Convert HTML content to Markdown
		const turndown = new Turndown( {
			headingStyle: 'atx',
			hr: '---',
			codeBlockStyle: 'fenced',
		} );
		const markdown = cleanConvertedMarkdown( turndown.turndown( html ) );

		// Insert at the current selection point
		this.onButton( null, () => markdown );
	}

	onPasteLink( url ) {
		this.onButton( null, text => {
			if ( ! text ) {
				return url;
			}

			// If we're replacing an existing link, don't format.
			if ( text.match( /^https?:\/\/\S*$/ ) ) {
				return url;
			}

			return `[${ text }](${ url })`;
		} );
	}

	onSubmit( e ) {
		e.preventDefault();
		// Removing this synchronously is important: React state updates do not
		// necessarily flush before the successful submit navigates away.
		window.removeEventListener( 'beforeunload', this.warnBeforeLeaving );
		this.setState( { isPublishing: true } );

		this.props.onSubmit( compileMarkdown( this.state.content ), this.state.content, this.props.title );
	}

	onSave = () => {
		this.props.onSave( compileMarkdown( this.state.content ), this.state.content );
	}

	onBlur() {
		const { selectionStart, selectionEnd } = this.textarea;

		const lastSelection = [ selectionStart, selectionEnd ];

		this.setState( {
			lastSelection,
			hasFocus: false,
		} );
	}

	onFocus() {
		this.setState( {
			lastSelection: null,
			hasFocus: true,
		} );
	}

	onButton( e, apply ) {
		e && e.preventDefault();

		this.setState(
			state => {
				let { selectionStart, selectionEnd } = this.textarea;
				if ( state.lastSelection ) {
					[ selectionStart, selectionEnd ] = state.lastSelection;
				}
				const content = state.content;

				const current = content.substring( selectionStart, selectionEnd );
				const next = apply( current );

				// Adjust cursor.
				const nextEnd = selectionEnd + ( next.length - current.length );
				const nextStart = selectionStart === selectionEnd ? nextEnd : selectionStart;

				const nextParts = [
					content.substring( 0, selectionStart ),
					next,
					content.substring( selectionEnd ),
				];

				return {
					content: nextParts.join( '' ),
					lastSelection: [
						nextStart,
						nextEnd,
					],
				};
			},
			this.restoreSelection
		);
	}

	restoreSelection = () => {
		// Force the selection back.
		const [ selectionStart, selectionEnd ] = this.state.lastSelection;
		if ( this.textarea ) {
			this.textarea.selectionStart = selectionStart;
			this.textarea.selectionEnd = selectionEnd;
			this.focus();
			this.setState( { lastSelection: null } );
		}
	}

	onUpload( files ) {
		this.setState( state => ( { uploading: [ ...state.uploading, ...files ] } ) );

		// Start uploads and build placeholder array.
		const placeholders = files.map( file => {
			const placeholder = `<!-- Uploading ${ file.name }… -->`;

			this.props.onUpload( file ).then( id => {
				const data = media.getSingle( this.props.media, id );

				// Videos are embedded natively from a bare URL on its own line.
				const isVideo = file.type.startsWith( 'video/' );
				const replacement = isVideo
					? data.source_url
					: `<img alt="${ data.title.raw }" src="${ data.source_url }" />`;

				this.setState( state => {
					const content = state.content.replace( placeholder, replacement );

					const nextUploading = state.uploading.filter( item => item !== file );

					return {
						content,
						uploading: nextUploading,
					};
				} );
			} );

			return placeholder;
		} );

		// Insert placeholders into the text
		this.onButton( null, () => `\n${ placeholders.join( '\n' ) }\n` );
	}

	getCompletion() {
		const { completion, content } = this.state;

		if ( ! completion ) {
			return null;
		}

		const completionProps = {
			key: completion.key,
			coords: completion.coords,
			text: content.substring( completion.start + 1, completion.end ),
			trigger: completion.key,
			onSelect: val => {
				const content = this.state.content;
				const before = content.substring( 0, completion.start );

				const nextParts = [
					before,
					val,
					content.substring( completion.end ),
				];
				const nextCursor = before.length + val.length;

				this.setState(
					{
						completion: null,
						content: nextParts.join( '' ),
						lastSelection: [ nextCursor, nextCursor ],
					},
					this.restoreSelection
				);
			},
			onCancel: () => this.setState( { completion: null } ),
		};

		const Handler = completions[ completion.key ];
		if ( ! Handler ) {
			return null;
		}
		return <Handler { ...completionProps } />;
	}

	focus() {
		if ( ! this.textarea ) {
			return;
		}

		this.textarea.focus();
	}

	render() {
		const { content, count, hasFocus, height, mode } = this.state;

		const shortcuts = {};
		Object.keys( BUTTONS ).forEach( buttonType => {
			const button = BUTTONS[ buttonType ];
			if ( ! button.key ) {
				return;
			}

			shortcuts[ button.key ] = {
				allowInInput: true,
				callback: e => this.onButton( e, button.apply ),
			};
		} );

		const PreviewComponent = this.props.previewComponent || Preview;

		const isPreviewing = mode === 'preview';

		return (
			<form
				className={ [
					'pb-7',
					this.props.className,
				].filter( Boolean ).join( ' ' ) }
				onSubmit={ e => this.onSubmit( e ) }
			>
				<Shortcuts keys={ hasFocus ? shortcuts : null } />

				<div className="flex justify-between -mb-px z-2 relative text-[#504C4C]">
					<ul className="flex list-none p-0 m-0 text-sm">
						<Tab
							title="Write"
							value="edit"
							checked={ mode === 'edit' }
							onSelect={ value => this.setState( { mode: value } ) }
						/>
						<Tab
							title="Preview"
							value="preview"
							checked={ mode === 'preview' }
							onSelect={ value => this.setState( { mode: value } ) }
						/>
					</ul>

					{ mode === 'edit' ? (
						<ul className="flex list-none p-0 m-0 text-xs">
							{ Object.keys( BUTTONS ).map( type => {
								if ( BUTTONS[ type ].separator ) {
									return (
										<span
											key={ type }
											className="hidden ml-2"
										/>
									);
								}

								return (
									<EditorButton
										key={ type }
										icon={ BUTTONS[ type ].icon }
										title={ BUTTONS[ type ].title }
										onSelect={ e => this.onButton( e, BUTTONS[type].apply ) }
									/>
								);
							} ) }
						</ul>
					) : null }
				</div>

				<div className="relative text-base leading-7">
					<DropUpload
						allowMultiple
						className="mb-4"
						statusClassName={ isPreviewing ? 'hidden' : 'border border-[#d9d9d9] [border-top-style:dashed] rounded-bl rounded-br py-[0.2em] px-[9px] bg-hm-light-grey' }
						files={ this.state.uploading }
						onUpload={ file => this.onUpload( file ) }
					>
						{ mode === 'preview' ? (
							<PreviewComponent>{ content || '*Nothing to preview*' }</PreviewComponent>
						) : (
							<textarea
								ref={ el => this.updateTextarea( el ) }
								className="Editor-editor min-h-72 max-h-120 resize-y rounded-none rounded-tr border border-b-0 border-[#d9d9d9] bg-white pt-4 pb-4 block px-[15px] w-full focus:outline-hidden placeholder:font-normal placeholder:text-gray-400"
								aria-label={ this.props.placeholder }
								placeholder={ this.props.placeholder }
								style={ { height } }
								value={ content }
								onBlur={ () => this.onBlur() }
								onFocus={ () => this.onFocus() }
								onChange={ e => this.setState( { content: e.target.value } ) }
								onKeyDown={ e => this.onKeyDown( e ) }
								onKeyUp={ e => this.onKeyUp( e ) }
								onPaste={ this.onPaste }
							/>
						) }
					</DropUpload>
					<Prompt
						when={ ! this.state.isPublishing && ! this.props.isSubmitting && this.hasChanges() }
						message={ navigateWarning }
					/>

					{ mode !== 'preview' ? this.getCompletion() : null }
				</div>

				<div className="Editor-footer flex flex-wrap justify-between items-start gap-3">
					<div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-5 text-gray-500">
						<span>{ count === 1 ? '1 word' : `${ count.toLocaleString() } words` }</span>
						<a
							className="text-gray-500 hover:text-hm-vibrant-blue hover:underline"
							href="https://commonmark.org/help/"
							rel="noopener noreferrer"
							target="_blank"
						>
							Markdown help ↗
						</a>
						{ this.props.lastSave && (
							<span>Last saved <FormattedRelative value={ this.props.lastSave } /></span>
						) }
						{ this.props.footerDetails }
					</div>
					<span className="flex flex-wrap justify-end items-center gap-2 ml-auto [&>.btn]:m-0">
						{ this.props.onDelete && (
							<Button
								className="text-[#b42318]! enabled:hover:bg-[#fef3f2]!"
								disabled={ this.props.isSubmitting }
								type="tertiary"
								onClick={ this.props.onDelete }
							>
								{ this.props.deleteText || 'Move to Trash' }
							</Button>
						) }
						{ this.props.onCancel ? (
							<Button
								className="mb-0"
								disabled={ this.props.isSubmitting }
								onClick={ this.props.onCancel }
							>
								Cancel
							</Button>
						) : null }
						{ this.props.onSave && (
							<Button
								className="mb-0"
								disabled={ this.props.isSubmitting }
								onClick={ this.onSave }
							>
								{ this.props.saveText || 'Save' }
							</Button>
						) }
						<Button
							className="mb-0"
							disabled={ this.props.isSubmitting }
							submit type="primary"
						>
							{ this.props.submitText }
						</Button>
					</span>
				</div>
			</form>
		);
	}
}

Editor.defaultProps = {
	initialValue: '',
	placeholder: 'Write a comment…',
	submitText: 'Comment',
};

Editor.propTypes = {
	className: PropTypes.string,
	initialTitle: PropTypes.string,
	title: PropTypes.string,
	placeholder: PropTypes.string,
	previewComponent: PropTypes.func,
	footerDetails: PropTypes.node,
	saveText: PropTypes.string,
	isSubmitting: PropTypes.bool,
	submitText: PropTypes.string,
	onCancel: PropTypes.func,
	onDelete: PropTypes.func,
	deleteText: PropTypes.string,
	onSubmit: PropTypes.func.isRequired,
};

const mapStateToProps = state => {
	return {
		media: state.media,
	};
};

const mapDispatchToProps = dispatch => {
	return {
		onUpload: file => dispatch( media.uploadSingle( file ) ),
	};
};

const ConnectedEditor = connect(
	mapStateToProps,
	mapDispatchToProps,
	null,
	{
		withRef: true,
	}
)( Editor );
ConnectedEditor.prototype.focus = function () {
	// Pass through focus()
	this.getWrappedInstance().focus();
};
export default ConnectedEditor;
